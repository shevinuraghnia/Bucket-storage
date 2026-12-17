const express = require('express');
const multer = require('multer');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const os = require('os');

const app = express();
const upload = multer({ limits: { fileSize: 30 * 1024 * 1024 } });
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

// Lokasi folder penyimpanan bucket
const defaultDir = path.join(__dirname, 'storage/buckets');
const BUCKET_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'bucket-storage-data')
  : defaultDir;

if (!fs.existsSync(BUCKET_DIR)) {
  fs.mkdirSync(BUCKET_DIR, { recursive: true });
  if (process.env.VERCEL && fs.existsSync(defaultDir)) {
    fs.cpSync(defaultDir, BUCKET_DIR, { recursive: true });
  }
}

const urutanDefault = [
  'bucket-akademik',
  'bucket-dosen',
  'bucket-materi',
  'bucket-administrasi',
  'bucket-arsip'
];

// Hitung jumlah file dan ukuran folder secara rekursif
function hitungIsiFolder(dirPath) {
  let fileCount = 0;
  let totalSize = 0;
  if (!fs.existsSync(dirPath)) return { fileCount, totalSize };

  for (const item of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (item.name.startsWith('.')) continue;
    const full = path.join(dirPath, item.name);
    if (item.isDirectory()) {
      const sub = hitungIsiFolder(full);
      fileCount += sub.fileCount;
      totalSize += sub.totalSize;
    } else {
      fileCount += 1;
      totalSize += fs.statSync(full).size;
    }
  }
  return { fileCount, totalSize };
}

function amankanPath(base, target = '') {
  const bersih = String(target).replace(/\\/g, '/').replace(/\.\./g, '');
  const full = path.resolve(base, bersih);
  if (!full.startsWith(path.resolve(base))) {
    throw new Error('Path tidak valid');
  }
  return full;
}

// Ambil semua bucket
app.get('/api/buckets', (req, res) => {
  const entries = fs.readdirSync(BUCKET_DIR, { withFileTypes: true });
  let totalSize = 0;

  const buckets = entries
    .filter(e => e.isDirectory() && !e.name.startsWith('.'))
    .map(e => {
      const info = hitungIsiFolder(path.join(BUCKET_DIR, e.name));
      totalSize += info.totalSize;
      return {
        name: e.name,
        fileCount: info.fileCount,
        size: info.totalSize
      };
    });

  buckets.sort((a, b) => {
    const ia = urutanDefault.indexOf(a.name);
    const ib = urutanDefault.indexOf(b.name);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.name.localeCompare(b.name);
  });

  res.json({ buckets, totalSize });
});

// Buat bucket baru
app.post('/api/buckets', (req, res) => {
  const nama = String(req.body.name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-');

  if (!nama) return res.status(400).json({ error: 'Nama bucket wajib diisi' });

  const target = amankanPath(BUCKET_DIR, nama);
  if (!fs.existsSync(target)) {
    fs.mkdirSync(target, { recursive: true });
  }
  res.json({ name: nama });
});

// Hapus bucket
app.delete('/api/buckets/:bucket', (req, res) => {
  const target = amankanPath(BUCKET_DIR, req.params.bucket);
  if (fs.existsSync(target)) {
    fs.rmSync(target, { recursive: true, force: true });
  }
  res.json({ deleted: true });
});

// Lihat daftar folder dan file di dalam bucket
app.get('/api/buckets/:bucket/items', (req, res) => {
  const folderRel = String(req.query.folder || '').replace(/^\/+|\/+$/g, '');
  const bucketPath = amankanPath(BUCKET_DIR, req.params.bucket);
  const targetDir = amankanPath(bucketPath, folderRel);

  if (!fs.existsSync(targetDir)) {
    return res.json({ folders: [], files: [] });
  }

  const folders = [];
  const files = [];

  for (const item of fs.readdirSync(targetDir, { withFileTypes: true })) {
    if (item.name.startsWith('.')) continue;
    const full = path.join(targetDir, item.name);
    const relPath = folderRel ? `${folderRel}/${item.name}` : item.name;
    const stat = fs.statSync(full);

    if (item.isDirectory()) {
      const sub = hitungIsiFolder(full);
      folders.push({
        name: item.name,
        path: relPath,
        fileCount: sub.fileCount
      });
    } else {
      files.push({
        name: item.name,
        path: relPath,
        folder: folderRel,
        size: stat.size,
        mtime: stat.mtime,
        url: `/api/buckets/${encodeURIComponent(req.params.bucket)}/download?path=${encodeURIComponent(relPath)}`
      });
    }
  }

  res.json({ folders, files });
});

// Buat folder baru di dalam bucket
app.post('/api/buckets/:bucket/folders', (req, res) => {
  const parent = String(req.body.parent || '').replace(/^\/+|\/+$/g, '');
  const nama = String(req.body.name || '').trim().replace(/[<>:"/\\|?*]/g, '_');
  if (!nama) return res.status(400).json({ error: 'Nama folder kosong' });

  const bucketPath = amankanPath(BUCKET_DIR, req.params.bucket);
  const rel = parent ? `${parent}/${nama}` : nama;
  const target = amankanPath(bucketPath, rel);

  fs.mkdirSync(target, { recursive: true });
  res.json({ name: nama, path: rel });
});

// Hapus folder
app.delete('/api/buckets/:bucket/folders', (req, res) => {
  const bucketPath = amankanPath(BUCKET_DIR, req.params.bucket);
  const target = amankanPath(bucketPath, req.query.path || '');
  if (target !== bucketPath && fs.existsSync(target)) {
    fs.rmSync(target, { recursive: true, force: true });
  }
  res.json({ deleted: true });
});

// Upload file ke bucket / folder
app.post('/api/buckets/:bucket/upload', upload.array('files'), (req, res) => {
  const folderRel = String(req.body.folder || '').replace(/^\/+|\/+$/g, '');
  const bucketPath = amankanPath(BUCKET_DIR, req.params.bucket);
  const targetDir = amankanPath(bucketPath, folderRel);

  fs.mkdirSync(targetDir, { recursive: true });

  for (const file of req.files || []) {
    const safeName = path.basename(file.originalname);
    fs.writeFileSync(path.join(targetDir, safeName), file.buffer);
  }

  res.json({ uploaded: (req.files || []).length });
});

// Download / buka file
app.get('/api/buckets/:bucket/download', (req, res) => {
  const bucketPath = amankanPath(BUCKET_DIR, req.params.bucket);
  const filePath = amankanPath(bucketPath, req.query.path || '');
  if (!fs.existsSync(filePath)) return res.status(404).send('File tidak ditemukan');
  res.download(filePath);
});

// Hapus file
app.delete('/api/buckets/:bucket/files', (req, res) => {
  const bucketPath = amankanPath(BUCKET_DIR, req.params.bucket);
  const filePath = amankanPath(bucketPath, req.query.path || '');
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    fs.unlinkSync(filePath);
  }
  res.json({ deleted: true });
});

// Pencarian file berdasarkan nama di seluruh bucket
app.get('/api/search', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  if (!q) return res.json({ results: [] });

  const results = [];

  function telusuri(bucketName, relDir) {
    const currentDir = relDir
      ? path.join(BUCKET_DIR, bucketName, relDir)
      : path.join(BUCKET_DIR, bucketName);

    for (const item of fs.readdirSync(currentDir, { withFileTypes: true })) {
      if (item.name.startsWith('.')) continue;
      const relPath = relDir ? `${relDir}/${item.name}` : item.name;
      const full = path.join(currentDir, item.name);

      if (item.isDirectory()) {
        telusuri(bucketName, relPath);
      } else if (item.name.toLowerCase().includes(q)) {
        const stat = fs.statSync(full);
        results.push({
          name: item.name,
          bucket: bucketName,
          folder: relDir,
          path: relPath,
          size: stat.size,
          mtime: stat.mtime,
          url: `/api/buckets/${encodeURIComponent(bucketName)}/download?path=${encodeURIComponent(relPath)}`
        });
      }
    }
  }

  for (const b of fs.readdirSync(BUCKET_DIR, { withFileTypes: true })) {
    if (b.isDirectory() && !b.name.startsWith('.')) {
      telusuri(b.name, '');
    }
  }

  res.json({ results });
});

if (process.env.NODE_ENV !== 'production') {
  app.listen(PORT, () => {
    console.log(`Server berjalan di http://localhost:${PORT}`);
  });
}
