'use strict';
'require fs';
'require poll';
'require ui';
'require view';

var BACKEND = '/usr/libexec/google-unlimited';
var TOKEN_FILE = '/tmp/gu-token';

function fmtSize(n) {
	if (!n && n !== 0)
		return '-';
	var units = [ 'B', 'KB', 'MB', 'GB' ], i = 0;
	while (n >= 1024 && i < units.length - 1) {
		n /= 1024;
		i++;
	}
	return (i ? n.toFixed(1) : n) + ' ' + units[i];
}

function fmtTime(ts) {
	if (!ts)
		return '-';
	var d = new Date(ts * 1000);
	function p(x) { return (x < 10 ? '0' : '') + x; }
	return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
		' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

function baseName(path) {
	var parts = String(path || '').split('/');
	return parts[parts.length - 1] || path;
}

return view.extend({
	handleSaveApply: null,
	handleSave: null,
	handleReset: null,

	load: function() {
		return L.resolveDefault(fs.exec(BACKEND, [ 'status' ]), null);
	},

	callBackend: function(args) {
		return fs.exec(BACKEND, args).then(function(res) {
			try {
				return JSON.parse(res.stdout || '{}');
			}
			catch (e) {
				return { ok: false, error: res.stderr || 'respons tidak valid' };
			}
		});
	},

	render: function(res) {
		var self = this;
		var status = {};
		try {
			status = JSON.parse((res && res.stdout) || '{}');
		}
		catch (e) {}

		var checklist = E('div', { 'id': 'gu-checklist' });
		var detail = E('div', { 'id': 'gu-detail' });
		var loginState = E('p', { 'id': 'gu-login-state' });
		var historyBody = E('tbody', { 'id': 'gu-history' });
		var logBox = E('pre', {
			'id': 'gu-log',
			'style': 'max-height:220px;overflow:auto;white-space:pre-wrap;word-break:break-all'
		});
		var dirsInput = E('textarea', {
			'id': 'gu-dirs',
			'class': 'cbi-input-textarea',
			'rows': 3,
			'style': 'width:100%',
			'placeholder': '/mnt/sda1/Google Photo'
		});
		dirsInput.value = (status.dirs || []).join('\n');

		var tokenInput = E('input', {
			'id': 'gu-token',
			'type': 'password',
			'class': 'cbi-input-text',
			'style': 'width:100%',
			'placeholder': _('Tempel oauth_token di sini'),
			'autocomplete': 'off'
		});

		function row(label, value) {
			return E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td left', 'style': 'width:220px' }, [ label ]),
				E('td', { 'class': 'td left' }, [ value ])
			]);
		}

		function checkItem(done, text) {
			return E('span', {
				'style': 'display:inline-block;margin-right:1.2em;font-weight:bold;color:' +
					(done ? '#2e7d32' : '#c62828')
			}, [ (done ? '✓ ' : '○ ') + text ]);
		}

		function update(st) {
			var dirsOk = (st.dirs || []).length > 0 &&
				(st.dirs_exist || []).every(function(x) { return x; });

			checklist.innerHTML = '';
			checklist.appendChild(checkItem(!!st.creds, _('1. Login Google')));
			checklist.appendChild(checkItem(dirsOk, _('2. Folder pantauan')));
			checklist.appendChild(checkItem(!!st.running, _('3. Service berjalan')));

			var badge = E('span', {
				'style': 'font-weight:bold;color:' + (st.running ? '#2e7d32' : '#c62828')
			}, [ st.running ? _('Berjalan') : _('Berhenti') ]);

			var dirsText = (st.dirs || []).map(function(d, i) {
				return d + (st.dirs_exist && !st.dirs_exist[i] ? ' (' + _('tidak ditemukan') + ')' : '');
			}).join(', ') || '-';

			detail.innerHTML = '';
			detail.appendChild(E('table', { 'class': 'table' }, [
				row(_('Status service'), badge),
				row(_('Akun Google'), st.account || (st.creds ? _('Sudah login') : _('Belum login'))),
				row(_('Jalan otomatis saat boot'), st.enabled ? _('Ya') : _('Tidak')),
				row(_('Folder pantauan'), dirsText),
				row(_('Total terupload'), String(st.total || 0) + ' ' + _('file')),
				row(_('Lokasi data'), st.home || '-')
			]));

			loginState.textContent = st.creds
				? _('Sudah login') + (st.account ? ' ' + _('sebagai') + ' ' + st.account : '') +
					'. ' + _('Isi token baru hanya jika ingin ganti akun.')
				: _('Belum login. Ikuti langkah di bawah, upload tidak akan jalan sebelum login.');

			historyBody.innerHTML = '';
			var hist = st.history || [];
			if (!hist.length) {
				historyBody.appendChild(E('tr', { 'class': 'tr' }, [
					E('td', { 'class': 'td left', 'colspan': 3 }, [
						_('Belum ada upload. Taruh foto/video di folder pantauan, tunggu maksimal 1 menit.')
					])
				]));
			}
			hist.forEach(function(h) {
				historyBody.appendChild(E('tr', { 'class': 'tr' }, [
					E('td', { 'class': 'td left' }, [ fmtTime(h.ts) ]),
					E('td', { 'class': 'td left' }, [ baseName(h.path) ]),
					E('td', { 'class': 'td left' }, [ fmtSize(h.size) ])
				]));
			});

			logBox.textContent = (st.log || []).join('\n') || _('Belum ada log.');
			logBox.scrollTop = logBox.scrollHeight;
		}

		function refresh() {
			return self.callBackend([ 'status' ]).then(update);
		}

		function action(name, label) {
			return function(ev) {
				ev.target.disabled = true;
				self.callBackend([ name ]).then(function(r) {
					ui.addNotification(null, E('p',
						r.ok ? label + ' ' + _('berhasil.') :
							_('Gagal') + ': ' + (r.output || r.error || '')), r.ok ? 'info' : 'error');
					return refresh();
				}).finally(function() {
					ev.target.disabled = false;
				});
			};
		}

		function btn(label, name, cls) {
			return E('button', {
				'class': 'btn cbi-button ' + (cls || 'cbi-button-neutral'),
				'click': action(name, label)
			}, [ label ]);
		}

		var loginBtn = E('button', {
			'class': 'btn cbi-button cbi-button-apply',
			'click': function(ev) {
				var token = tokenInput.value.trim();
				if (!token) {
					ui.addNotification(null, E('p', _('Tempel oauth_token dulu.')), 'error');
					return;
				}
				ev.target.disabled = true;
				fs.write(TOKEN_FILE, token).then(function() {
					tokenInput.value = '';
					return self.callBackend([ 'login' ]);
				}).then(function(r) {
					ui.addNotification(null, E('p', r.ok
						? _('Login berhasil') + (r.account ? ' ' + _('sebagai') + ' ' + r.account : '') +
							'. ' + _('Service direstart, upload otomatis mulai.')
						: _('Login gagal') + ': ' + (r.error || '')), r.ok ? 'info' : 'error');
					return refresh();
				}).catch(function(e) {
					ui.addNotification(null, E('p', _('Login gagal') + ': ' + e.message), 'error');
				}).finally(function() {
					ev.target.disabled = false;
				});
			}
		}, [ _('Login') ]);

		var saveDirs = E('button', {
			'class': 'btn cbi-button cbi-button-apply',
			'click': function(ev) {
				var dirs = dirsInput.value.split('\n')
					.map(function(s) { return s.trim(); })
					.filter(function(s) { return s.length; });
				if (!dirs.length) {
					ui.addNotification(null, E('p', _('Isi minimal satu folder.')), 'error');
					return;
				}
				ev.target.disabled = true;
				self.callBackend([ 'set-dirs' ].concat(dirs)).then(function(r) {
					if (r.ok) {
						var msg = _('Folder pantauan disimpan.');
						if (r.missing && r.missing.length)
							msg += ' ' + _('Peringatan, folder tidak ditemukan') + ': ' + r.missing.join(', ');
						if (r.restarted)
							msg += ' ' + _('Service direstart agar langsung memindai.');
						ui.addNotification(null, E('p', msg), 'info');
					}
					else {
						ui.addNotification(null, E('p', _('Gagal') + ': ' + (r.error || '')), 'error');
					}
					return refresh();
				}).finally(function() {
					ev.target.disabled = false;
				});
			}
		}, [ _('Simpan Folder') ]);

		update(status);
		poll.add(refresh, 5);

		return E('div', {}, [
			E('h2', {}, [ _('Google Photo Unlimited') ]),
			E('div', { 'class': 'cbi-map-descr' }, [
				_('Foto dan video baru di folder pantauan diupload otomatis ke Google Photos (dicek tiap 60 detik). File yang sudah terupload tidak diupload ulang. Cukup selesaikan 3 langkah di bawah.')
			]),
			E('div', { 'class': 'cbi-section' }, [
				checklist,
				detail,
				E('div', { 'style': 'display:flex;gap:.5em;flex-wrap:wrap;margin-top:1em' }, [
					btn(_('Start'), 'start', 'cbi-button-positive'),
					btn(_('Stop'), 'stop', 'cbi-button-negative'),
					btn(_('Restart / Pindai Sekarang'), 'restart'),
					btn(_('Aktifkan saat Boot'), 'enable'),
					btn(_('Matikan saat Boot'), 'disable')
				])
			]),

			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, [ _('Langkah 1 — Login Akun Google') ]),
				loginState,
				E('ol', {}, [
					E('li', {}, [
						_('Di browser HP/komputer buka '),
						E('a', {
							'href': 'https://accounts.google.com/embedded/setup/v2/android',
							'target': '_blank', 'rel': 'noreferrer'
						}, [ 'accounts.google.com/embedded/setup/v2/android' ]),
						_(' lalu login akun Google tujuan dan klik "I agree". Halaman yang muter terus itu normal.')
					]),
					E('li', {}, [ _('Buka DevTools (F12) → Application/Storage → Cookies → https://accounts.google.com.') ]),
					E('li', {}, [ _('Salin nilai cookie bernama oauth_token.') ]),
					E('li', {}, [ _('Tempel token itu di kotak bawah ini, lalu klik Login. Token hanya disimpan di router ini, jangan bagikan ke siapa pun.') ])
				]),
				tokenInput,
				E('div', { 'style': 'margin-top:.5em' }, [ loginBtn ])
			]),

			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, [ _('Langkah 2 — Folder Pantauan') ]),
				E('p', {}, [
					_('Satu folder per baris. Semua foto/video baru di folder ini (termasuk subfolder) akan diupload. Contoh folder di harddisk/flashdisk USB: /mnt/sda1/Google Photo. Folder harus sudah ada.')
				]),
				dirsInput,
				E('div', { 'style': 'margin-top:.5em' }, [ saveDirs ])
			]),

			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, [ _('Langkah 3 — Selesai, Biarkan Otomatis') ]),
				E('p', {}, [
					_('Taruh foto/video di folder pantauan (misalnya lewat Samba/NAS). Maksimal 1 menit file mulai diupload; pantau hasilnya di tabel dan log bawah ini. Tombol "Restart / Pindai Sekarang" memaksa pemindaian saat itu juga.')
				]),
				E('h4', {}, [ _('Upload Terakhir') ]),
				E('table', { 'class': 'table' }, [
					E('thead', {}, [
						E('tr', { 'class': 'tr table-titles' }, [
							E('th', { 'class': 'th left' }, [ _('Waktu') ]),
							E('th', { 'class': 'th left' }, [ _('File') ]),
							E('th', { 'class': 'th left' }, [ _('Ukuran') ])
						])
					]),
					historyBody
				]),
				E('h4', {}, [ _('Log Watcher') ]),
				logBox
			])
		]);
	}
});
