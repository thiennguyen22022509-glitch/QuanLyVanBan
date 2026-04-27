const express = require('express');
const { google } = require('googleapis');
const session = require('express-session');
const multer = require('multer');
const fs = require('fs');
require('dotenv').config();

const app = express();
const upload = multer({ dest: 'uploads/' });

app.use(session({
    secret: 'secret-key',
    resave: false,
    saveUninitialized: true
}));
app.use(express.json());
app.use(express.static('public'));

const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.REDIRECT_URL
);

app.get('/auth/google', (req, res) => {
    const url = oauth2Client.generateAuthUrl({
        access_type: 'offline',
        scope: ['https://www.googleapis.com/auth/drive.file']
    });
    res.redirect(url);
});

app.get('/auth/callback', async (req, res) => {
    const { code } = req.query;
    try {
        const { tokens } = await oauth2Client.getToken(code);
        oauth2Client.setCredentials(tokens);
        req.session.tokens = tokens;
        res.redirect('/');
    } catch (error) {
        res.send('Loi dang nhap: ' + error.message);
    }
});

app.get('/api/files', async (req, res) => {
    if (!req.session.tokens) return res.status(401).json({ error: 'Chua dang nhap' });
    oauth2Client.setCredentials(req.session.tokens);
    const drive = google.drive({ version: 'v3', auth: oauth2Client });
    const response = await drive.files.list({ pageSize: 50, fields: 'files(id, name)' });
    res.json(response.data.files);
});

app.post('/api/upload', upload.single('file'), async (req, res) => {
    if (!req.session.tokens) return res.status(401).json({ error: 'Chua dang nhap' });
    oauth2Client.setCredentials(req.session.tokens);
    const drive = google.drive({ version: 'v3', auth: oauth2Client });
    const fileMetadata = { name: req.file.originalname };
    const media = { mimeType: req.file.mimetype, body: fs.createReadStream(req.file.path) };
    const response = await drive.files.create({ resource: fileMetadata, media: media, fields: 'id' });
    fs.unlinkSync(req.file.path);
    res.json(response.data);
});

app.delete('/api/files/:id', async (req, res) => {
    if (!req.session.tokens) return res.status(401).json({ error: 'Chua dang nhap' });
    oauth2Client.setCredentials(req.session.tokens);
    const drive = google.drive({ version: 'v3', auth: oauth2Client });
    await drive.files.delete({ fileId: req.params.id });
    res.json({ success: true });
});

// Quan trọng: Render cần binding đúng PORT
app.listen(process.env.PORT || 10000, '0.0.0.0', () => {
    console.log(`Server chay tai port ${process.env.PORT || 10000}`);
});