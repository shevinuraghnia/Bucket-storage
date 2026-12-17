let daftarBucket = [];
let bucketAktif = '';
let folderAktif = '';
let modeDialog = '';

const elBucketList = document.getElementById('bucketList');
const elTotalInfo = document.getElementById('totalInfo');
const elBreadcrumb = document.getElementById('breadcrumb');
const elDropzone = document.getElementById('dropzone');
const elFileContainer = document.getElementById('fileContainer');
const elSearch = document.getElementById('searchInput');
const elFileInput = document.getElementById('fileInput');

const elModal = document.getElementById('dialogModal');
const elDialogTitle = document.getElementById('dialogTitle');
const elDialogForm = document.getElementById('dialogForm');
const elDialogInput = document.getElementById('dialogInput');

function formatUkuran(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const satuan = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  const nilai = bytes / Math.pow(1024, i);
  return (i === 0 ? nilai : nilai.toFixed(1)) + ' ' + satuan[i];
}

async function muatBuckets(pilihBucket) {
  const res = await fetch('/api/buckets');
  const data = await res.json();
  daftarBucket = data.buckets || [];

  elTotalInfo.textContent = `Total terpakai: ${formatUkuran(data.totalSize)} di ${daftarBucket.length} bucket`;

  if (pilihBucket) {
    bucketAktif = pilihBucket;
  } else if (!daftarBucket.find(b => b.name === bucketAktif)) {
    bucketAktif = daftarBucket.length ? daftarBucket[0].name : '';
    folderAktif = '';
  }

  renderSidebar();
  if (elSearch.value.trim()) {
    cariFile(elSearch.value.trim());
  } else {
    muatIsiFolder();
  }
}

function renderSidebar() {
  elBucketList.innerHTML = '';
  daftarBucket.forEach(b => {
    const btn = document.createElement('button');
    btn.className = 'bucket-row' + (b.name === bucketAktif ? ' active' : '');
    btn.innerHTML = `<span>${b.name}</span><span class="bucket-count">${b.fileCount}</span>`;
    btn.onclick = () => {
      bucketAktif = b.name;
      folderAktif = '';
      elSearch.value = '';
      renderSidebar();
      muatIsiFolder();
    };
    elBucketList.appendChild(btn);
  });
}

function updateHeader() {
  if (!bucketAktif) {
    elBreadcrumb.textContent = 'Belum ada bucket';
    elDropzone.textContent = 'Buat bucket terlebih dahulu';
    return;
  }

  if (!folderAktif) {
    elBreadcrumb.textContent = bucketAktif;
    elDropzone.textContent = `Seret file ke sini untuk mengunggah ke ${bucketAktif}/`;
  } else {
    const parts = folderAktif.split('/');
    let html = `<a href="#" data-path="">${bucketAktif}</a>`;
    let cur = '';
    parts.forEach((p, idx) => {
      cur = cur ? `${cur}/${p}` : p;
      if (idx === parts.length - 1) {
        html += ` / ${p}`;
      } else {
        html += ` / <a href="#" data-path="${cur}">${p}</a>`;
      }
    });
    elBreadcrumb.innerHTML = html;
    elBreadcrumb.querySelectorAll('a').forEach(a => {
      a.onclick = (e) => {
        e.preventDefault();
        folderAktif = a.dataset.path;
        elSearch.value = '';
        muatIsiFolder();
      };
    });
    elDropzone.textContent = `Seret file ke sini untuk mengunggah ke ${bucketAktif}/${folderAktif}/`;
  }
}

async function muatIsiFolder() {
  updateHeader();
  if (!bucketAktif) {
    elFileContainer.innerHTML = '<div class="empty-msg">Belum ada bucket.</div>';
    return;
  }

  const res = await fetch(`/api/buckets/${encodeURIComponent(bucketAktif)}/items?folder=${encodeURIComponent(folderAktif)}`);
  const data = await res.json();
  renderTabel(data.folders || [], data.files || [], false);
}

function renderTabel(folders, files, isSearch) {
  if (folders.length === 0 && files.length === 0 && !folderAktif) {
    elFileContainer.innerHTML = `<div class="empty-msg">${isSearch ? 'Tidak ada file yang cocok dengan kata kunci pencarian.' : 'Folder ini kosong. Unggah file atau buat folder baru.'}</div>`;
    return;
  }

  let rows = '';

  if (folderAktif && !isSearch) {
    const induk = folderAktif.split('/').slice(0, -1).join('/');
    rows += `
      <tr>
        <td colspan="4"><a class="folder-link" data-folder="${induk}">.. (Kembali)</a></td>
      </tr>
    `;
  }

  if (folders.length === 0 && files.length === 0 && folderAktif && !isSearch) {
    rows += `<tr><td colspan="4"><div class="empty-msg">Folder ini kosong. Unggah file atau buat folder baru.</div></td></tr>`;
  }

  folders.forEach(f => {
    rows += `
      <tr>
        <td>
          <span class="tag">FOLDER</span>
          <a class="folder-link" data-folder="${f.path}" data-bucket="${f.bucket || bucketAktif}">${f.name}</a>
        </td>
        <td>${f.fileCount} file</td>
        <td>-</td>
        <td style="text-align:right">
          <button class="btn btn-danger btn-small" data-hapus-folder="${f.path}">Hapus</button>
        </td>
      </tr>
    `;
  });

  files.forEach(file => {
    const ext = (file.name.split('.').pop() || 'FILE').toUpperCase();
    const lokasi = isSearch ? `<span class="sub-path">${file.bucket}/${file.folder ? file.folder + '/' : ''}</span>` : '';
    rows += `
      <tr>
        <td>
          <span class="tag">${ext}</span> ${file.name}
          ${lokasi}
        </td>
        <td>${formatUkuran(file.size)}</td>
        <td>${new Date(file.mtime).toLocaleDateString('id-ID')}</td>
        <td style="text-align:right">
          <a class="btn btn-default btn-small" style="text-decoration:none" href="${file.url}" target="_blank">Unduh</a>
          <button class="btn btn-danger btn-small" data-hapus-file="${file.path}" data-file-bucket="${file.bucket || bucketAktif}">Hapus</button>
        </td>
      </tr>
    `;
  });

  elFileContainer.innerHTML = `
    <table class="file-table">
      <thead>
        <tr>
          <th>Nama</th>
          <th>Ukuran</th>
          <th>Tanggal</th>
          <th style="text-align:right">Aksi</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;

  elFileContainer.querySelectorAll('[data-folder]').forEach(el => {
    el.onclick = () => {
      if (el.dataset.bucket) bucketAktif = el.dataset.bucket;
      folderAktif = el.dataset.folder;
      elSearch.value = '';
      renderSidebar();
      muatIsiFolder();
    };
  });

  elFileContainer.querySelectorAll('[data-hapus-folder]').forEach(btn => {
    btn.onclick = async () => {
      await fetch(`/api/buckets/${encodeURIComponent(bucketAktif)}/folders?path=${encodeURIComponent(btn.dataset.hapusFolder)}`, { method: 'DELETE' });
      muatBuckets(bucketAktif);
    };
  });

  elFileContainer.querySelectorAll('[data-hapus-file]').forEach(btn => {
    btn.onclick = async () => {
      const b = btn.dataset.fileBucket || bucketAktif;
      await fetch(`/api/buckets/${encodeURIComponent(b)}/files?path=${encodeURIComponent(btn.dataset.hapusFile)}`, { method: 'DELETE' });
      muatBuckets(bucketAktif);
    };
  });
}

async function unggahFile(fileList) {
  if (!bucketAktif || !fileList.length) return;
  const formData = new FormData();
  formData.append('folder', folderAktif);
  for (const f of fileList) {
    formData.append('files', f);
  }
  await fetch(`/api/buckets/${encodeURIComponent(bucketAktif)}/upload`, {
    method: 'POST',
    body: formData
  });
  elFileInput.value = '';
  muatBuckets(bucketAktif);
}

async function cariFile(keyword) {
  if (!keyword) {
    muatIsiFolder();
    return;
  }
  const res = await fetch(`/api/search?q=${encodeURIComponent(keyword)}`);
  const data = await res.json();
  renderTabel([], data.results || [], true);
}

// Dialog tambah bucket / tambah folder
function bukaDialog(mode, judul, placeholder) {
  modeDialog = mode;
  elDialogTitle.textContent = judul;
  elDialogInput.value = '';
  elDialogInput.placeholder = placeholder;
  elModal.classList.remove('hidden');
  setTimeout(() => elDialogInput.focus(), 30);
}

document.getElementById('dialogCancel').onclick = () => elModal.classList.add('hidden');

elDialogForm.onsubmit = async (e) => {
  e.preventDefault();
  const nama = elDialogInput.value.trim();
  if (!nama) return;

  if (modeDialog === 'bucket') {
    const res = await fetch('/api/buckets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: nama })
    });
    const data = await res.json();
    elModal.classList.add('hidden');
    if (data.name) {
      folderAktif = '';
      muatBuckets(data.name);
    }
  } else if (modeDialog === 'folder') {
    await fetch(`/api/buckets/${encodeURIComponent(bucketAktif)}/folders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ parent: folderAktif, name: nama })
    });
    elModal.classList.add('hidden');
    muatBuckets(bucketAktif);
  }
};

document.getElementById('btnBuatBucket').onclick = () => bukaDialog('bucket', 'Buat bucket baru', 'Contoh: bucket-akademik');
document.getElementById('btnFolderBaru').onclick = () => {
  if (bucketAktif) bukaDialog('folder', 'Buat folder baru', 'Contoh: Data_Mahasiswa');
};

document.getElementById('btnHapusBucket').onclick = async () => {
  if (!bucketAktif) return;
  await fetch(`/api/buckets/${encodeURIComponent(bucketAktif)}`, { method: 'DELETE' });
  bucketAktif = '';
  folderAktif = '';
  muatBuckets();
};

document.getElementById('btnUnggah').onclick = () => elFileInput.click();
elDropzone.onclick = () => elFileInput.click();
elFileInput.onchange = () => unggahFile(elFileInput.files);

elDropzone.ondragover = (e) => {
  e.preventDefault();
  elDropzone.classList.add('dragover');
};
elDropzone.ondragleave = () => elDropzone.classList.remove('dragover');
elDropzone.ondrop = (e) => {
  e.preventDefault();
  elDropzone.classList.remove('dragover');
  if (e.dataTransfer.files.length) unggahFile(e.dataTransfer.files);
};

elSearch.oninput = () => cariFile(elSearch.value.trim());

muatBuckets();
