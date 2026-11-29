// Thẻ Thông tin cá nhân: xem hồ sơ, sửa → gửi duyệt; QL/QT chọn xem hồ sơ người khác (chỉ xem); QT đặt lại mật khẩu.
(function () {
  var el = UI.el;
  var dangXem = null;   // Mã NV đang xem; null = hồ sơ của mình
  var cuaAi = null;     // người đăng nhập lúc chọn dangXem (đổi người thì bỏ lựa chọn cũ)

  // Kiểm tra nhẹ trước khi gửi; chuỗi rỗng là xóa trường, được phép.
  var KIEM_TRA = {
    NgaySinh: [/^\d{1,2}\/\d{1,2}\/\d{4}$/, 'Ngày sinh nhập dạng dd/mm/yyyy'],
    SDT: [/^0\d{8,10}$/, 'Số điện thoại gồm 9–11 chữ số, bắt đầu bằng 0'],
    Email: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Email không hợp lệ'],
    CCCD: [/^\d{9}(\d{3})?$/, 'Số CCCD gồm 12 chữ số (CMND cũ 9 chữ số)'],
    SoTaiKhoan: [/^\d{4,20}$/, 'Số tài khoản chỉ gồm chữ số']
  };
  var BO_KHOANG_TRANG = { SDT: 1, CCCD: 1, SoTaiKhoan: 1 };
  var LUA_CHON = { GioiTinh: ['', 'Nam', 'Nữ'] };

  App.dangKyThe({ id: 'hoso', ten: 'Thông tin cá nhân', quyenToiThieu: 'NV', ve: ve, capNhatDem: napTruoc });

  // Nạp ngầm hồ sơ của mình ngay khi vào trang (mỗi lệnh Apps Script mất ~2 giây) để bấm thẻ là hiện ngay (26/11/2026).
  // Chỉ giữ trong bộ nhớ lúc mở trang (hồ sơ có CCCD/STK nên không lưu xuống máy); dùng 1 lần, quá 5 phút thì bỏ.
  var truoc = null, dangTaiCuaToi = false;
  function napTruoc() {
    var u = App.nguoiDung;
    if (dangTaiCuaToi || (truoc && truoc.ma === u.ma)) return;
    truoc = { ma: u.ma, luc: Date.now(), hua: Api.goi('hoSo.get', {}, true) };
  }
  function layCuaToi() {
    var t = truoc;
    truoc = null;
    if (t && t.ma === App.nguoiDung.ma && Date.now() - t.luc < 5 * 60 * 1000) {
      UI.dangTai(true);
      return t.hua.then(function (kq) { UI.dangTai(false); return kq.ok ? kq : Api.goi('hoSo.get', {}); });
    }
    return Api.goi('hoSo.get', {});
  }

  function ve(vung) {
    var u = App.nguoiDung;
    if (cuaAi !== u.ma) { dangXem = null; cuaAi = u.ma; }
    var than = el('div', { class: 'the hs-luoi' });
    if (u.quyen === 'QL' || u.quyen === 'QT') vung.appendChild(oChon(than));
    vung.appendChild(than);
    tai(than);
  }

  function oChon(than) {
    var sel = el('select', { id: 'hs-chon', onchange: function () { dangXem = sel.value || null; tai(than); } },
      [el('option', { value: '', text: 'Hồ sơ của tôi' })]);
    Api.goi('hoSo.danhSach').then(function (kq) {
      if (!kq.ok) return;
      var toi = App.nguoiDung.ma.toUpperCase();
      kq.nhanVien.filter(function (n) { return String(n.ma).toUpperCase() !== toi; }).forEach(function (n) {
        sel.appendChild(el('option', { value: n.ma, text: (n.ten || n.ma) + ' – ' + n.ma + (n.trangThai === 'Nghi' ? ' (nghỉ)' : '') }));
      });
      if (dangXem) sel.value = dangXem;
    });
    var nut = el('button', { type: 'button', id: 'hs-tai-excel', class: 'btn g', text: 'Tải hồ sơ NV (Excel)', onclick: function () { taiExcel(nut); } });
    var khung = el('div', { id: 'hs-thieu-ds', hidden: true });
    var nutThieu = el('button', { type: 'button', id: 'hs-ai-thieu', class: 'btn g', text: 'Ai còn thiếu hồ sơ', onclick: function () { aiThieu(nutThieu, khung); } });
    return el('div', { class: 'card hs-chon-the' }, [el('label', { for: 'hs-chon', text: 'Xem hồ sơ của', style: 'margin-top:0' }), sel, nut, nutThieu, khung]);
  }

  // QL/QT: danh sách NV còn thiếu trường bắt buộc (phần 3). Chỉ tên trường, không có giá trị. Bấm lần nữa để ẩn.
  function aiThieu(nut, khung) {
    if (!khung.hidden) { khung.hidden = true; return; }
    nut.disabled = true;
    Api.goi('hoSo.thieu').then(function (kq) {
      nut.disabled = false;
      UI.xoa(khung).hidden = false;
      if (!kq.ok) { if (kq.loi !== 'HET_PHIEN') khung.appendChild(el('p', { class: 'loi-the', text: kq.thongBao || 'Không tải được danh sách' })); return; }
      var ten = function (ds) { return ds.map(function (t) { return UI.TEN_TRUONG[t] || t; }).join(', '); };
      if (!kq.ds.length) { khung.appendChild(el('p', { class: 'thanh-cong', text: 'Mọi nhân viên đã đủ hồ sơ bắt buộc 👍' })); return; }
      khung.appendChild(el('p', { class: 'hint', text: kq.ds.length + ' người còn thiếu hồ sơ bắt buộc. Bấm tên để xem hồ sơ.' }));
      var bang = el('table', { class: 'du-lieu' }, [el('thead', null, [el('tr', null,
        ['Tên', 'Chức vụ', 'Nơi làm việc', 'Còn thiếu', 'Đang chờ duyệt'].map(function (x) { return el('th', { text: x }); }))])]);
      var than = el('tbody');
      kq.ds.forEach(function (n) {
        var conThieu = n.thieu.filter(function (t) { return n.cho.indexOf(t) < 0; });
        than.appendChild(el('tr', { dataset: { ma: n.ma } }, [
          el('td', null, [el('a', { href: '#', text: n.ten || n.ma, onclick: function (ev) {
            ev.preventDefault(); var s = UI.$('hs-chon'); s.value = n.ma; s.dispatchEvent(new Event('change'));
          } })]),
          el('td', { text: n.chucVu }), el('td', { text: n.noiLamViec }),
          el('td', { class: 'hs-thieu-chu', text: ten(conThieu) || '—' }), el('td', { text: ten(n.cho) || '—' })]));
      });
      bang.appendChild(than);
      khung.appendChild(el('div', { class: 'cuon' }, [bang]));
    });
  }

  // QL/QT tải file Excel hồ sơ tất cả NV đang làm, đủ mọi trường (người dùng chốt 27/11/2026).
  function taiExcel(nut) {
    nut.disabled = true;
    var chu = nut.textContent;
    nut.textContent = 'Đang tạo file…';
    Api.goi('hoSo.xuat').then(function (kq) {
      if (!kq.ok) throw new Error(kq.thongBao || 'Không tải được hồ sơ');
      var ten = Object.assign({ TrangThai: 'Trạng thái' }, UI.TEN_TRUONG);
      var tt = { DangLam: 'Đang làm', Nghi: 'Đã nghỉ' };
      var dong = [kq.cot.map(function (c) { return ten[c] || c; })].concat(kq.nhanVien.map(function (n) {
        return kq.cot.map(function (c) { var v = n[c] == null ? '' : String(n[c]); return c === 'TrangThai' ? (tt[v] || v) : c === 'Quyen' ? (UI.TEN_QUYEN[v] || v) : v; });
      }));
      var rong = kq.cot.map(function (c, i) { return Math.min(40, Math.max(8, dong.reduce(function (m, d) { return Math.max(m, String(d[i]).length + 2); }, 0))); });
      return UI.xuatExcel('HoSo_NhanVien_DN4_' + UI.ngayFile() + '.xlsx', [{ ten: 'Hồ sơ NV', dong: dong, doRong: rong }]);
    }).catch(function (e) { alert(e.message || String(e)); })
      .then(function () { nut.disabled = false; nut.textContent = chu; });
  }

  function tai(than, thongBao) {
    var ma = dangXem;
    if (!ma) dangTaiCuaToi = true;
    (ma ? Api.goi('hoSo.get', { ma: ma }) : layCuaToi()).then(function (kq) {
      if (!ma) dangTaiCuaToi = false;
      if (!App.conHieuLuc() || ma !== dangXem) return;
      UI.xoa(than);
      if (!kq.ok) {
        if (kq.loi !== 'HET_PHIEN') than.appendChild(el('div', { class: 'card loi-the', text: kq.thongBao || 'Không tải được hồ sơ' }));
        return;
      }
      veHoSo(than, kq.hoSo, kq.yeuCau || {}, !ma, kq.thieu || []);
      if (thongBao) UI.$('hs-thong-bao').textContent = thongBao;
    });
  }

  function giaTri(v) { return v ? v : el('span', { class: 'trong', text: '—' }); }
  function hien(t) { return UI.TRUONG_AN.indexOf(t) < 0; }
  var SUA_HIEN = UI.TRUONG_SUA.filter(hien);   // các trường NV được sửa, trừ trường ẩn
  var CA_NHAN = SUA_HIEN.filter(function (t) { return UI.TRUONG_CONG_VIEC.indexOf(t) < 0; });

  function veHoSo(than, hs, yc, laCuaToi, thieu) {
    // trường bắt buộc còn trống và chưa gửi giá trị chờ duyệt → viền đỏ "Còn thiếu" (phần 3)
    function conThieu(t) { var y = yc[t]; return thieu.indexOf(t) >= 0 && !(y && y.TrangThai === 'Cho' && y.Moi); }
    var cv = el('div', { class: 'card', id: 'hs-congviec', dataset: { ma: hs.MaNV } },
      [el('h3', { text: 'Thông tin công việc' })]);
    UI.TRUONG_KHOA.filter(hien).forEach(function (t) {
      cv.appendChild(UI.dong(UI.TEN_TRUONG[t], giaTri(hs[t]), { dataset: { truong: t } }));
    });

    var cn = el('div', { class: 'card', id: 'hs-canhan' });
    var tb = el('div', { id: 'hs-thong-bao', class: 'thanh-cong', role: 'status' });
    function veXem() {
      UI.xoa(cn);
      cn.appendChild(el('h3', null, ['Thông tin cá nhân',
        laCuaToi ? el('button', { type: 'button', id: 'hs-sua', class: 'btn g nho', text: '✏️ Sửa', onclick: veSua }) : null]));
      function oXem(t) {
        var y = yc[t], b;
        if (y && y.TrangThai === 'Cho') {
          b = el('span', null, [el('span', { class: 'old', text: y.Cu || 'trống' }),
            el('span', { class: 'pend', text: '→ ' + (y.Moi || '(để trống)') + ' · ⏳ Chờ duyệt' })]);
        } else if (y && y.TrangThai === 'TuChoi') {
          b = el('span', null, [giaTri(hs[t]), el('span', { class: 'rej', text: 'Bị từ chối' + (y.LyDo ? ': ' + y.LyDo : '') })]);
        } else b = giaTri(hs[t]);
        if (conThieu(t)) b = el('span', null, [b, el('span', { class: 'hs-thieu-nhan', text: 'Còn thiếu' })]);
        return UI.dong(UI.TEN_TRUONG[t], b, { class: 'row' + (conThieu(t) ? ' hs-thieu' : ''), dataset: { truong: t } });
      }
      // Email, Mã C2C, Mã CH, User đấu nối, User Mplus2: hiện ở mục công việc (NV vẫn sửa qua nút Sửa)
      Array.prototype.slice.call(cv.querySelectorAll('[data-cv-sua]')).forEach(function (x) { x.remove(); });
      UI.TRUONG_CONG_VIEC.forEach(function (t) { var d = oXem(t); d.dataset.cvSua = '1'; cv.appendChild(d); });
      CA_NHAN.forEach(function (t) { cn.appendChild(oXem(t)); });
      var soThieu = SUA_HIEN.filter(conThieu).length;
      if (soThieu) cn.insertBefore(el('p', { class: 'hs-thieu-tb', text: laCuaToi
        ? 'Còn ' + soThieu + ' thông tin bắt buộc chưa có (viền đỏ). Bấm ✏️ Sửa để bổ sung rồi Gửi duyệt.'
        : 'Còn ' + soThieu + ' thông tin bắt buộc chưa có (viền đỏ).' }), cn.children[1] || null);
      cn.appendChild(tb);
    }

    function veSua() {
      tb.textContent = '';
      UI.xoa(cn);
      cn.appendChild(el('h3', { text: 'Sửa thông tin cá nhân' }));
      cn.appendChild(el('p', { class: 'hint', text: 'Thay đổi chỉ có hiệu lực sau khi quản trị duyệt.' }));
      var banDau = {};
      SUA_HIEN.forEach(function (t) {
        var y = yc[t];
        var v = y && y.TrangThai === 'Cho' ? (y.Moi || '') : (hs[t] || '');
        banDau[t] = v;
        var id = 'hs-o-' + t, o;
        if (LUA_CHON[t]) {
          var ds = LUA_CHON[t].slice();
          if (ds.indexOf(v) < 0) ds.push(v);
          o = el('select', { id: id, dataset: { o: t } }, ds.map(function (x) { return el('option', { value: x, text: x || '—' }); }));
        } else {
          o = el('input', { id: id, dataset: { o: t }, autocomplete: 'off',
            type: t === 'Email' ? 'email' : t === 'SDT' ? 'tel' : 'text',
            inputmode: BO_KHOANG_TRANG[t] ? 'numeric' : null,
            placeholder: t === 'NgaySinh' ? 'dd/mm/yyyy' : null });
        }
        o.value = v;
        cn.appendChild(el('div', { class: 'row sua' + (conThieu(t) ? ' hs-thieu' : ''), dataset: { truong: t } }, [el('label', { for: id, text: UI.TEN_TRUONG[t], style: 'margin:0' }), o]));
      });
      var loi = el('div', { id: 'hs-loi', class: 'loi', role: 'alert' });
      var gui = el('button', { type: 'button', id: 'hs-gui', class: 'btn', text: 'Gửi duyệt' });
      cn.appendChild(loi);
      cn.appendChild(el('div', { class: 'nhom-nut' }, [gui,
        el('button', { type: 'button', id: 'hs-huy', class: 'btn g', text: 'Hủy', onclick: veXem })]));
      gui.addEventListener('click', function () {
        var thayDoi = {}, so = 0;
        for (var i = 0; i < SUA_HIEN.length; i++) {
          var t = SUA_HIEN[i];
          var v = cn.querySelector('[data-o="' + t + '"]').value.trim();
          if (BO_KHOANG_TRANG[t]) v = v.replace(/[\s.]/g, '');
          if (v === banDau[t].trim()) continue;
          if (v && KIEM_TRA[t] && !KIEM_TRA[t][0].test(v)) { loi.textContent = KIEM_TRA[t][1]; return; }
          thayDoi[t] = v; so++;
        }
        if (!so) { loi.textContent = 'Bạn chưa thay đổi thông tin nào'; return; }
        loi.textContent = '';
        gui.disabled = true;
        Api.goi('hoSo.guiSua', { thayDoi: thayDoi }).then(function (kq) {
          gui.disabled = false;
          if (!kq.ok) { if (kq.loi !== 'HET_PHIEN') loi.textContent = kq.thongBao || 'Không gửi được'; return; }
          tai(than, kq.soYeuCau ? 'Đã gửi ' + kq.soYeuCau + ' thay đổi, chờ quản trị duyệt.' : 'Không có thay đổi mới.');
        });
      });
      var dau = cn.querySelector('.hs-thieu [data-o]') || cn.querySelector('[data-o]');
      if (dau) { dau.focus(); if (dau.scrollIntoView) dau.scrollIntoView({ block: 'center' }); }
    }

    veXem();
    than.appendChild(cv);
    than.appendChild(cn);
    // từ nút "Cập nhật ngay" của việc nhắc hồ sơ: mở thẳng màn sửa, con trỏ ở ô thiếu đầu tiên
    if (laCuaToi && App.moHoSoSua) { App.moHoSoSua = false; veSua(); }

    if (!laCuaToi && App.nguoiDung.quyen === 'QT') {
      var nut = el('button', { type: 'button', id: 'hs-dat-lai-mk', class: 'btn g', text: '🔑 Đặt lại mật khẩu' });
      nut.addEventListener('click', function () {
        var ten = (hs.HoTen || hs.MaNV) + ' (' + hs.MaNV + ')';
        if (!window.confirm('Đặt lại mật khẩu của ' + ten + ' về mật khẩu mặc định? Người này sẽ phải đổi mật khẩu khi đăng nhập lần tới.')) return;
        nut.disabled = true;
        Api.goi('admin.datLaiMatKhau', { ma: hs.MaNV }).then(function (kq) {
          nut.disabled = false;
          if (kq.loi === 'HET_PHIEN') return;
          tb.className = kq.ok ? 'thanh-cong' : 'loi';
          tb.textContent = kq.ok ? 'Đã đặt lại mật khẩu của ' + ten + ' về mật khẩu mặc định.' : (kq.thongBao || 'Không đặt lại được');
        });
      });
      than.appendChild(el('div', { class: 'card' }, [el('h3', { text: 'Tài khoản' }),
        el('p', { class: 'hint', text: 'Dùng khi nhân viên quên mật khẩu. Mật khẩu mặc định nằm trong sheet CauHinh.' }), nut]));
    }
  }
})();
