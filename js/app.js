/**
 * ============================================================================
 * SI-LANSIA — FRONTEND SPA (Instant UX + SWR Cache + Deduplikasi Request)
 * ============================================================================
 */

const STATE = {
  token: localStorage.getItem('silansia_token') || '',
  user: JSON.parse(localStorage.getItem('silansia_user') || 'null'),
  page: 'dashboard',
  cache: JSON.parse(localStorage.getItem('silansia_swr') || '{}'),
  inflight: {}
};

// ============================================================================
// 1. HELPER API & SWR CACHE (Bebas Delay Antar Menu)
// ============================================================================
async function apiPost(action, payload = {}) {
  const key = action + JSON.stringify(payload);
  if (STATE.inflight[key]) return STATE.inflight[key];

  const req = fetch(GAS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, token: STATE.token, ...payload })
  })
    .then(r => r.json())
    .then(res => {
      delete STATE.inflight[key];
      if (res.code === 'UNAUTHORIZED') {
        logout();
        throw new Error(res.message);
      }
      return res;
    })
    .catch(err => {
      delete STATE.inflight[key];
      throw err;
    });

  STATE.inflight[key] = req;
  return req;
}

function getSWR(key, fetcher, onData) {
  if (STATE.cache[key]) onData(STATE.cache[key], true);
  fetcher().then(res => {
    if (res && res.success) {
      STATE.cache[key] = res.data;
      localStorage.setItem('silansia_swr', JSON.stringify(STATE.cache));
      onData(res.data, false);
    }
  }).catch(err => toast(err.message || 'Gagal memuat data', 'error'));
}

function toast(msg, type = 'info') {
  const el = document.createElement('div');
  el.className = 'toast toast-' + type;
  el.textContent = msg;
  document.getElementById('toast-container').appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

// ============================================================================
// 2. AUTENTIKASI & NAVIGASI SPA
// ============================================================================
function initApp() {
  if (STATE.token && STATE.user) {
    document.getElementById('auth-screen').classList.add('hidden');
    document.getElementById('app-shell').classList.remove('hidden');
    document.getElementById('user-name').textContent = STATE.user.nama_lengkap;
    document.getElementById('user-role').textContent = STATE.user.role;

    const isAdmin = STATE.user.role === 'Admin Sistem' || STATE.user.role === 'Admin Dinkes';
    document.querySelectorAll('.admin-only').forEach(el => {
      el.classList.toggle('hidden', !isAdmin);
    });
    document.getElementById('admin-menu-group').classList.toggle('hidden', !isAdmin);

    navigate(STATE.page);
  } else {
    document.getElementById('auth-screen').classList.remove('hidden');
    document.getElementById('app-shell').classList.add('hidden');
  }
}

function logout() {
  STATE.token = '';
  STATE.user = null;
  localStorage.removeItem('silansia_token');
  localStorage.removeItem('silansia_user');
  initApp();
}

function navigate(page) {
  STATE.page = page;
  document.querySelectorAll('.nav-item').forEach(el => {
    el.classList.toggle('active', el.dataset.page === page);
  });
  document.getElementById('sidebar').classList.remove('open');

  const titles = {
    dashboard: 'Dashboard Capaian SPM',
    skrining: 'Entri Skrining Lansia (SKILAS / P3G)',
    lansia: 'Data Master Lansia',
    rujukan: 'Rujukan & Cetak Surat A4',
    laporan: 'Laporan Resmi & Ekspor',
    master: 'Master Wilayah & Manajemen Akun',
    docengine: 'Doc Engine — Template & Verifikasi QR',
    logs: 'Log Aktivitas & Migrasi Database'
  };
  document.getElementById('page-title').textContent = titles[page] || 'SI-LANSIA';

  if (page === 'dashboard') renderDashboard();
  else if (page === 'lansia') renderLansia();
  else if (page === 'skrining') renderSkrining();
  else if (page === 'rujukan') renderRujukan();
  else if (page === 'laporan') renderLaporan();
  else if (page === 'master') renderMaster();
  else if (page === 'docengine') renderDocEngine();
  else if (page === 'logs') renderLogs();
}

// ============================================================================
// 3. RENDER HALAMAN
// ============================================================================
function renderDashboard() {
  const container = document.getElementById('page-content');
  getSWR('dashboard', () => apiPost('getDashboard'), (d) => {
    const kpi = d.kpi || {};
    document.getElementById('badge-rujukan').textContent = kpi.risikoTinggi || 0;

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="card card-highlight">
          <div class="kpi-label">Capaian Target SPM</div>
          <div class="kpi-value" style="color:var(--accent);">${kpi.capaianPersen || 0}%</div>
          <div style="font-size:12px;color:#CBD5E1;">${kpi.totalSkrining || 0} dari ${kpi.totalTarget || 0} sasaran</div>
        </div>
        <div class="card">
          <div class="kpi-label">Total Lansia Terdaftar</div>
          <div class="kpi-value">${kpi.totalLansia || 0}</div>
          <div style="font-size:12px;color:var(--success);">Basis data terpusat</div>
        </div>
        <div class="card">
          <div class="kpi-label">Risiko Tinggi / Perlu Rujukan</div>
          <div class="kpi-value" style="color:var(--danger);">${kpi.risikoTinggi || 0}</div>
          <div style="font-size:12px;color:var(--text-muted);">${kpi.totalRujukan || 0} surat rujukan terbit</div>
        </div>
      </div>

      <div class="dash-grid">
        <div class="card">
          <h3 style="font-size:15px;margin-bottom:12px;">Riwayat Skrining Terbaru</h3>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Nama</th><th>Kampung</th><th>Status</th></tr></thead>
              <tbody>
                ${(d.recentSkrining || []).map(s => `
                  <tr>
                    <td><b>${s.nama_lansia}</b><br/><span style="font-size:11px;color:var(--text-muted);">${s.tgl_skrining}</span></td>
                    <td>${s.kampung}</td>
                    <td><span class="pill ${s.status_risiko === 'Risiko Tinggi' ? 'pill-red' : 'pill-green'}">${s.status_risiko}</span></td>
                  </tr>
                `).join('') || '<tr><td colspan="3">Belum ada data skrining.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <h3 style="font-size:15px;margin-bottom:12px;">Capaian per Kampung</h3>
          ${(d.wilayahStats || []).map(w => {
            const pct = w.target > 0 ? Math.min(100, Math.round((w.capaian / w.target) * 100)) : 0;
            return `
              <div style="margin-bottom:12px;">
                <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;">
                  <span><b>${w.nama_kampung}</b></span>
                  <span>${w.capaian}/${w.target} (${pct}%)</span>
                </div>
                <div style="height:8px;background:var(--bg);border-radius:999px;overflow:hidden;">
                  <div style="height:100%;width:${pct}%;background:var(--accent);border-radius:999px;"></div>
                </div>
              </div>
            `;
          }).join('') || '<p style="font-size:13px;color:var(--text-muted);">Belum ada data wilayah.</p>'}
        </div>

        <div class="card">
          <h3 style="font-size:15px;margin-bottom:12px;">Ringkasan Target SPM</h3>
          <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px 0;">
            <div style="width:130px;height:130px;border-radius:50%;background:conic-gradient(var(--accent) ${kpi.capaianPersen || 0}%, #E2E8F0 0);display:flex;align-items:center;justify-content:center;">
              <div style="width:94px;height:94px;border-radius:50%;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;">
                <b style="font-size:20px;">${kpi.capaianPersen || 0}%</b>
                <span style="font-size:10px;color:var(--text-muted);">Tercapai</span>
              </div>
            </div>
            <button onclick="navigate('laporan')" class="btn btn-secondary btn-sm" style="margin-top:16px;">Buka Laporan Resmi</button>
          </div>
        </div>
      </div>
    `;
  });
}

function renderLansia() {
  const container = document.getElementById('page-content');
  container.innerHTML = `
    <div class="card" style="margin-bottom:18px;">
      <h3 style="font-size:15px;margin-bottom:12px;">Tambah Data Lansia Baru</h3>
      <form id="form-lansia" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;">
        <input id="l-nik" class="form-control" placeholder="NIK (16 digit)" required />
        <input id="l-nama" class="form-control" placeholder="Nama Lengkap" required />
        <input id="l-tgl" type="date" class="form-control" required />
        <select id="l-jk" class="form-control"><option value="L">Laki-laki</option><option value="P">Perempuan</option></select>
        <input id="l-kampung" class="form-control" placeholder="Nama Kampung/Desa" required />
        <button type="submit" class="btn btn-primary">Simpan Lansia</button>
      </form>
    </div>
    <div class="card">
      <h3 style="font-size:15px;margin-bottom:12px;">Daftar Lansia Terdaftar</h3>
      <div id="lansia-table" class="table-wrap">Memuat data...</div>
    </div>
  `;

  document.getElementById('form-lansia').onsubmit = async (e) => {
    e.preventDefault();
    const res = await apiPost('saveLansia', {
      nik: document.getElementById('l-nik').value,
      nama_lengkap: document.getElementById('l-nama').value,
      tgl_lahir: document.getElementById('l-tgl').value,
      jenis_kelamin: document.getElementById('l-jk').value,
      id_kampung: document.getElementById('l-kampung').value
    });
    if (res.success) {
      toast(res.message, 'success');
      e.target.reset();
      renderLansia();
    } else toast(res.message, 'error');
  };

  getSWR('lansia', () => apiPost('getLansia'), (rows) => {
    document.getElementById('lansia-table').innerHTML = `
      <table>
        <thead><tr><th>NIK</th><th>Nama Lengkap</th><th>JK</th><th>Kampung</th><th>Aksi</th></tr></thead>
        <tbody>
          ${rows.map(r => `
            <tr>
              <td>${r.nik}</td>
              <td><b>${r.nama_lengkap}</b></td>
              <td>${r.jenis_kelamin}</td>
              <td>${r.id_kampung}</td>
              <td><button class="btn btn-secondary btn-sm" onclick="navigate('skrining')">Skrining</button></td>
            </tr>
          `).join('') || '<tr><td colspan="5">Belum ada data lansia.</td></tr>'}
        </tbody>
      </table>
    `;
  });
}

function renderSkrining() {
  const container = document.getElementById('page-content');
  container.innerHTML = `
    <div class="card" style="max-width:720px;">
      <h3 style="font-size:16px;margin-bottom:14px;">Form Skrining Kesehatan Lansia (SKILAS / P3G)</h3>
      <form id="form-skrining">
        <div class="form-group">
          <label>Pilih Lansia</label>
          <select id="s-lansia" class="form-control" required><option value="">Memuat daftar lansia...</option></select>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div class="form-group">
            <label>Tanggal Skrining</label>
            <input id="s-tgl" type="date" class="form-control" value="${new Date().toISOString().slice(0,10)}" required />
          </div>
          <div class="form-group">
            <label>Lokasi Kegiatan</label>
            <select id="s-lokasi" class="form-control">
              <option>Posyandu Lansia</option><option>Poli Puskesmas</option><option>Kunjungan Rumah</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label>Indikator Risiko (Centang jika ditemukan gangguan)</label>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:13px;">
            <label><input type="checkbox" class="ind-chk" value="kognitif" /> Penurunan Kognitif</label>
            <label><input type="checkbox" class="ind-chk" value="mobilitas" /> Keterbatasan Mobilitas</label>
            <label><input type="checkbox" class="ind-chk" value="malnutrisi" /> Risiko Malnutrisi</label>
            <label><input type="checkbox" class="ind-chk" value="penglihatan" /> Gangguan Penglihatan</label>
            <label><input type="checkbox" class="ind-chk" value="pendengaran" /> Gangguan Pendengaran</label>
            <label><input type="checkbox" class="ind-chk" value="depresi" /> Gejala Depresi</label>
          </div>
        </div>
        <button type="submit" class="btn btn-primary">Simpan &amp; Klasifikasi Risiko</button>
      </form>
    </div>
  `;

  getSWR('lansia', () => apiPost('getLansia'), (rows) => {
    document.getElementById('s-lansia').innerHTML = rows.map(r => `<option value="${r.id_lansia}">${r.nama_lengkap} (${r.id_kampung})</option>`).join('');
  });

  document.getElementById('form-skrining').onsubmit = async (e) => {
    e.preventDefault();
    const indikator = {};
    document.querySelectorAll('.ind-chk').forEach(c => { indikator[c.value] = c.checked; });
    const res = await apiPost('saveSkrining', {
      id_lansia: document.getElementById('s-lansia').value,
      tgl_skrining: document.getElementById('s-tgl').value,
      lokasi_kegiatan: document.getElementById('s-lokasi').value,
      indikator
    });
    if (res.success) {
      toast('Tersimpan! Status: ' + res.data.status_risiko, 'success');
      if (res.data.perlu_rujukan === 'Ya') navigate('rujukan');
    } else toast(res.message, 'error');
  };
}

function renderRujukan() {
  const container = document.getElementById('page-content');
  container.innerHTML = `
    <div class="card" style="margin-bottom:18px;">
      <h3 style="font-size:15px;margin-bottom:12px;">Terbitkan Surat Rujukan Individu (Format A4 PDF)</h3>
      <form id="form-rujukan" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;">
        <input id="r-lansia" class="form-control" placeholder="ID Lansia (contoh: LNS-...)" required />
        <input id="r-poli" class="form-control" placeholder="Tujuan Poli / RSUD" required />
        <input id="r-alasan" class="form-control" placeholder="Indikasi Risiko" required />
        <button type="submit" class="btn btn-primary">Cetak &amp; Simpan PDF A4</button>
      </form>
    </div>
    <div class="card">
      <h3 style="font-size:15px;margin-bottom:12px;">Riwayat Surat Rujukan</h3>
      <div id="rujukan-table" class="table-wrap">Memuat...</div>
    </div>
  `;

  document.getElementById('form-rujukan').onsubmit = async (e) => {
    e.preventDefault();
    const res = await apiPost('cetakRujukanA4', {
      id_lansia: document.getElementById('r-lansia').value,
      tujuan_poli_faskes: document.getElementById('r-poli').value,
      alasan_risiko: document.getElementById('r-alasan').value
    });
    if (res.success) {
      toast(res.message, 'success');
      window.open(res.data.url_pdf_drive, '_blank');
      renderRujukan();
    } else toast(res.message, 'error');
  };

  getSWR('rujukan', () => apiPost('getRujukan'), (rows) => {
    document.getElementById('rujukan-table').innerHTML = `
      <table>
        <thead><tr><th>No. Surat</th><th>ID Lansia</th><th>Tujuan Poli</th><th>Tanggal</th><th>Berkas</th></tr></thead>
        <tbody>
          ${rows.map(r => `
            <tr>
              <td><b>${r.no_surat}</b></td>
              <td>${r.id_lansia}</td>
              <td>${r.tujuan_poli_faskes}</td>
              <td>${r.tgl_terbit}</td>
              <td><a href="${r.url_pdf_drive}" target="_blank" class="btn btn-secondary btn-sm">Buka PDF</a></td>
            </tr>
          `).join('') || '<tr><td colspan="5">Belum ada surat rujukan.</td></tr>'}
        </tbody>
      </table>
    `;
  });
}

function renderLaporan() {
  const container = document.getElementById('page-content');
  container.innerHTML = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px;">
        <h3 style="font-size:16px;">Rekapitulasi Capaian SPM per Kampung</h3>
        <div style="display:flex;gap:8px;">
          <button id="btn-export-csv" class="btn btn-secondary btn-sm">Ekspor CSV / Excel</button>
          <button onclick="window.print()" class="btn btn-primary btn-sm">Cetak Laporan PDF</button>
        </div>
      </div>
      <div id="laporan-table" class="table-wrap">Memuat...</div>
    </div>
  `;

  getSWR('dashboard', () => apiPost('getDashboard'), (d) => {
    const stats = d.wilayahStats || [];
    document.getElementById('laporan-table').innerHTML = `
      <table>
        <thead><tr><th>Puskesmas</th><th>Kampung / Desa</th><th>Target Sasaran</th><th>Diskrining</th><th>Capaian (%)</th></tr></thead>
        <tbody>
          ${stats.map(w => {
            const pct = w.target > 0 ? Math.round((w.capaian / w.target) * 100) : 0;
            return `<tr><td>${w.nama_puskesmas}</td><td><b>${w.nama_kampung}</b></td><td>${w.target}</td><td>${w.capaian}</td><td><span class="pill ${pct >= 80 ? 'pill-green' : 'pill-amber'}">${pct}%</span></td></tr>`;
          }).join('') || '<tr><td colspan="5">Belum ada data.</td></tr>'}
        </tbody>
      </table>
    `;

    document.getElementById('btn-export-csv').onclick = () => {
      const csv = ['Puskesmas,Kampung,Target,Diskrining'].concat(stats.map(w => `${w.nama_puskesmas},${w.nama_kampung},${w.target},${w.capaian}`)).join('\n');
      const blob = new Blob([csv], { type: 'text/csv' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'Laporan_SPM_SILANSIA.csv';
      a.click();
    };
  });
}

function renderMaster() {
  const container = document.getElementById('page-content');
  container.innerHTML = `
    <div class="card" style="margin-bottom:18px;">
      <h3 style="font-size:15px;margin-bottom:12px;">Tambah Master Wilayah &amp; Target SPM</h3>
      <form id="form-wilayah" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;">
        <input id="w-pkm" class="form-control" placeholder="Nama Puskesmas" required />
        <input id="w-kpg" class="form-control" placeholder="Nama Kampung" required />
        <input id="w-target" type="number" class="form-control" placeholder="Target Sasaran Lansia" required />
        <button type="submit" class="btn btn-primary">Simpan Wilayah</button>
      </form>
    </div>
    <div class="card">
      <h3 style="font-size:15px;margin-bottom:12px;">Daftar Pengguna (RBAC)</h3>
      <div id="users-table" class="table-wrap">Memuat...</div>
    </div>
  `;

  document.getElementById('form-wilayah').onsubmit = async (e) => {
    e.preventDefault();
    const res = await apiPost('saveMasterWilayah', {
      nama_puskesmas: document.getElementById('w-pkm').value,
      nama_kampung: document.getElementById('w-kpg').value,
      target_sasaran_lansia: document.getElementById('w-target').value
    });
    if (res.success) { toast(res.message, 'success'); e.target.reset(); }
    else toast(res.message, 'error');
  };

  getSWR('users', () => apiPost('getUsers'), (rows) => {
    document.getElementById('users-table').innerHTML = `
      <table>
        <thead><tr><th>Username</th><th>Nama Lengkap</th><th>Peran</th><th>Puskesmas</th><th>Status</th></tr></thead>
        <tbody>
          ${rows.map(u => `<tr><td>${u.username}</td><td><b>${u.nama_lengkap}</b></td><td>${u.role}</td><td>${u.id_puskesmas}</td><td><span class="pill pill-green">${u.status_aktif}</span></td></tr>`).join('')}
        </tbody>
      </table>
    `;
  });
}

function renderDocEngine() {
  document.getElementById('page-content').innerHTML = `
    <div class="card" style="max-width:640px;">
      <h3 style="font-size:16px;margin-bottom:10px;">Doc Engine — Pindai Template Google Docs ({{...}})</h3>
      <form id="form-de-scan" style="display:flex;gap:10px;">
        <input id="de-fileid" class="form-control" placeholder="Masukkan File ID Google Docs Template" required />
        <button type="submit" class="btn btn-primary">Pindai</button>
      </form>
      <div id="de-list" style="margin-top:16px;"></div>
    </div>
  `;
  document.getElementById('form-de-scan').onsubmit = async (e) => {
    e.preventDefault();
    const res = await apiPost('de.pindaiTemplate', { fileId: document.getElementById('de-fileid').value });
    if (res.success) toast(res.message, 'success');
    else toast(res.message, 'error');
  };
}

function renderLogs() {
  const container = document.getElementById('page-content');
  container.innerHTML = `
    <div class="card" style="margin-bottom:18px;">
      <h3 style="font-size:15px;margin-bottom:10px;">Migrasi Database Antar-Spreadsheet (Dry-Run / Eksekusi)</h3>
      <form id="form-migrasi" style="display:flex;gap:10px;flex-wrap:wrap;">
        <input id="m-src" class="form-control" style="flex:1;min-width:220px;" placeholder="ID / URL Spreadsheet Lama" required />
        <select id="m-sheet" class="form-control" style="width:180px;">
          <option value="Data_Lansia">Data_Lansia</option>
          <option value="Master_Wilayah">Master_Wilayah</option>
        </select>
        <button type="submit" class="btn btn-secondary">Simulasi Dry-Run</button>
      </form>
    </div>
    <div class="card">
      <h3 style="font-size:15px;margin-bottom:12px;">Log Aktivitas Sistem</h3>
      <div id="logs-table" class="table-wrap">Memuat...</div>
    </div>
  `;

  document.getElementById('form-migrasi').onsubmit = async (e) => {
    e.preventDefault();
    const res = await apiPost('runMigrasi', {
      sourceId: document.getElementById('m-src').value,
      sheetName: document.getElementById('m-sheet').value,
      dryRun: true
    });
    if (res.success) toast(res.message, 'success');
    else toast(res.message, 'error');
  };

  getSWR('logs', () => apiPost('getLogs'), (rows) => {
    document.getElementById('logs-table').innerHTML = `
      <table>
        <thead><tr><th>Waktu</th><th>User</th><th>Aksi</th><th>Modul</th><th>Detail</th></tr></thead>
        <tbody>
          ${rows.slice(0, 30).map(l => `<tr><td>${l.timestamp}</td><td>${l.id_user}</td><td><b>${l.aksi}</b></td><td>${l.modul}</td><td>${l.detail_perubahan}</td></tr>`).join('')}
        </tbody>
      </table>
    `;
  });
}

// ============================================================================
// 4. EVENT LISTENERS
// ============================================================================
document.getElementById('login-form').onsubmit = async (e) => {
  e.preventDefault();
  const btn = document.getElementById('btn-login');
  btn.textContent = 'Memproses...';
  try {
    const res = await apiPost('login', {
      username: document.getElementById('login-user').value,
      password: document.getElementById('login-pass').value
    });
    if (res.success) {
      STATE.token = res.data.token;
      STATE.user = res.data.user;
      localStorage.setItem('silansia_token', STATE.token);
      localStorage.setItem('silansia_user', JSON.stringify(STATE.user));
      initApp();
    } else toast(res.message, 'error');
  } catch (err) {
    toast('Gagal terhubung ke server GAS.', 'error');
  } finally {
    btn.textContent = 'Masuk ke Aplikasi';
  }
};

document.querySelectorAll('.nav-item').forEach(el => {
  el.onclick = () => navigate(el.dataset.page);
});
document.getElementById('btn-logout').onclick = logout;
document.getElementById('btn-quick-skrining').onclick = () => navigate('skrining');
document.getElementById('mobile-menu-btn').onclick = () => {
  document.getElementById('sidebar').classList.toggle('open');
};

initApp();
