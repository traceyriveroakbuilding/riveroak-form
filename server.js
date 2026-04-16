const express = require('express');
const multer = require('multer');
const fetch = require('node-fetch');
const FormData = require('form-data');
const path = require('path');
const cors = require('cors');
const fs = require('fs');
const ExcelJS = require('exceljs');
const nodemailer = require('nodemailer');

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

const SHEET_ID    = process.env.SHEET_ID    || '5647021084987268';
const API_TOKEN   = process.env.API_TOKEN   || '95RpmnNlMSZWk2CZy29Q4euHjcFXv689OmoLf';
const SMARTSHEET_BASE = 'https://api.smartsheet.com/2.0';
const EXCEL_DIR   = path.join(__dirname, 'submissions');

// ── Email config (set these as environment variables on Render) ──────────────
const SMTP_HOST   = process.env.SMTP_HOST;    // e.g. smtp.office365.com
const SMTP_PORT   = parseInt(process.env.SMTP_PORT || '587');
const SMTP_USER   = process.env.SMTP_USER;    // your work email address
const SMTP_PASS   = process.env.SMTP_PASS;    // your email password or app password
const EMAIL_TO    = process.env.EMAIL_TO || 'tracey@riveroakbuilding.com';
const EMAIL_FROM  = process.env.EMAIL_FROM || SMTP_USER;

if (!fs.existsSync(EXCEL_DIR)) fs.mkdirSync(EXCEL_DIR);

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ── Smartsheet: get columns ──────────────────────────────────────────────────
app.get('/api/columns', async (req, res) => {
  try {
    const r = await fetch(`${SMARTSHEET_BASE}/sheets/${SHEET_ID}/columns`, {
      headers: { Authorization: `Bearer ${API_TOKEN}` }
    });
    res.json(await r.json());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Smartsheet: submit rows + Excel + email ──────────────────────────────────
app.post('/api/rows', async (req, res) => {
  try {
    // 1. Send to Smartsheet
    const r = await fetch(`${SMARTSHEET_BASE}/sheets/${SHEET_ID}/rows`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${API_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(req.body)
    });
    const data = await r.json();

    // 2. Write to Excel and email (non-blocking)
    setImmediate(async () => {
      try {
        const filePath = await appendToExcel(req.body);
        await sendEmail(filePath, req.body);
      } catch (e) {
        console.error('Post-submit error (non-fatal):', e.message);
      }
    });

    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Smartsheet: attach image to row ─────────────────────────────────────────
app.post('/api/attach/:rowId', upload.single('file'), async (req, res) => {
  try {
    const file = req.file;
    if (!file) return res.status(400).json({ error: 'No file provided' });

    const form = new FormData();
    form.append('file', file.buffer, {
      filename: file.originalname,
      contentType: file.mimetype,
      knownLength: file.size
    });

    const r = await fetch(`${SMARTSHEET_BASE}/sheets/${SHEET_ID}/rows/${req.params.rowId}/attachments`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${API_TOKEN}`, ...form.getHeaders() },
      body: form
    });
    res.json(await r.json());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Download latest Excel ────────────────────────────────────────────────────
app.get('/api/download-excel', (req, res) => {
  const files = fs.readdirSync(EXCEL_DIR).filter(f => f.endsWith('.xlsx')).sort().reverse();
  if (!files.length) return res.status(404).json({ error: 'No submissions yet.' });
  res.download(path.join(EXCEL_DIR, files[0]), 'riveroak-selections.xlsx');
});

// ── Excel helper ─────────────────────────────────────────────────────────────
async function appendToExcel(rows) {
  const now = new Date();
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const filePath = path.join(EXCEL_DIR, `${month}.xlsx`);

  const workbook = new ExcelJS.Workbook();
  if (fs.existsSync(filePath)) await workbook.xlsx.readFile(filePath);

  let sheet = workbook.getWorksheet('Selections');
  if (!sheet) {
    sheet = workbook.addWorksheet('Selections');
    sheet.columns = [
      { header: 'Submitted At', key: 'submittedAt', width: 22 },
      { header: 'Section',      key: 'section',     width: 22 },
      { header: 'Field',        key: 'field',        width: 28 },
      { header: 'Value',        key: 'value',        width: 40 },
    ];
    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2D5016' } };
    headerRow.alignment = { vertical: 'middle' };
    headerRow.height = 20;
  }

  const submittedAt = now.toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true
  });

  rows.forEach(row => {
    const cells = row.cells || [];
    sheet.addRow({
      submittedAt,
      section: cells[0] ? cells[0].value : '',
      field:   cells[1] ? cells[1].value : '',
      value:   cells[2] ? cells[2].value : '',
    });
  });

  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const fgColor = rowNumber % 2 === 0 ? 'FFF5F5F3' : 'FFFFFFFF';
    row.eachCell(cell => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fgColor } };
    });
  });

  await workbook.xlsx.writeFile(filePath);
  return filePath;
}

// ── Email helper ─────────────────────────────────────────────────────────────
async function sendEmail(filePath, rows) {
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    console.warn('Email not configured — skipping. Set SMTP_HOST, SMTP_USER, SMTP_PASS env vars.');
    return;
  }

  // Extract client info from the first few rows if present
  let clientName = '';
  let clientAddress = '';
  let clientEmail = '';
  let clientPhone = '';
  rows.forEach(row => {
    const cells = row.cells || [];
    const section = cells[0] ? cells[0].value : '';
    const field   = cells[1] ? cells[1].value : '';
    const value   = cells[2] ? cells[2].value : '';
    if (section === 'Client Info' && field === 'Client Name')      clientName    = value;
    if (section === 'Client Info' && field === 'Property Address') clientAddress = value;
    if (section === 'Client Info' && field === 'Email')            clientEmail   = value;
    if (section === 'Client Info' && field === 'Phone')            clientPhone   = value;
  });

  const subject = clientName
    ? `New home selections — ${clientName}${clientAddress ? ' | ' + clientAddress : ''}`
    : 'New home selections submitted — Riveroak Building';

  const bodyText = [
    'A new home selections form has been submitted.',
    '',
    clientName    ? `Client:   ${clientName}`    : '',
    clientAddress ? `Address:  ${clientAddress}` : '',
    clientEmail   ? `Email:    ${clientEmail}`   : '',
    clientPhone   ? `Phone:    ${clientPhone}`   : '',
    '',
    'The full selections are attached as an Excel file.',
    '',
    '— Riveroak Building Form',
  ].filter(Boolean).join('\n');

  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_PORT === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });

  // Display as if from the client, reply goes to client
  const fromDisplay = clientName
    ? `"${clientName} via Riveroak Form" <${EMAIL_FROM}>`
    : `"Riveroak Building Form" <${EMAIL_FROM}>`;

  const mailOptions = {
    from: fromDisplay,
    to: EMAIL_TO,
    subject,
    text: bodyText,
    attachments: [
      { filename: 'riveroak-selections.xlsx', path: filePath }
    ],
  };

  // Reply-to and CC set to client if they provided an email
  if (clientEmail) {
    mailOptions.replyTo = clientName
      ? `"${clientName}" <${clientEmail}>`
      : clientEmail;
    mailOptions.cc = clientEmail;
  }

  await transporter.sendMail(mailOptions);

  console.log(`Email sent to ${EMAIL_TO} for submission: ${clientName || '(no name)'}`);
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Riveroak form server running on port ${PORT}`));
