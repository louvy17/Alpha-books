
import * as db from './store.js';
const $ = sel => document.querySelector(sel);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
})[c]);
const money = n => new Intl.NumberFormat('vi-VN').format(n) + ' ₫';
const link = (route, label, cls = '') => `<a class="${cls}" href="#${route}">${label}</a>`;
const button = (act, label, data = '', cls = '') => `
      <button class="${cls}" data-act="${act}" data-id="${esc(data)}">${label}</button>
    `;
const field = (label, name, value = '', type = 'text', attrs = 'required') => `
      <label>
        ${label}
        <input type="${type}" name="${name}" value="${esc(value)}" ${attrs}>
      </label>
    `;
const option = (s, match, label = s) => `<option value="${esc(s)}" ${s === match ? 'selected' : ''}>${esc(label)}</option>`;
const btn = t => `<button class="primary" type="submit">${t}</button>`;
const pic = b => `<img class="cover" src="${esc(b.cover)}" alt="Bìa ${esc(b.title)}">`;
const stock = b => b.stock ? 'Còn hàng' : 'Hết hàng';
const empty = (s, route = 'catalog', label = 'Xem tủ sách') => `<div class="empty"><p>${s}</p>${link(route, label, 'primary')}</div>`;
const path = () => location.hash.slice(1).split('?')[0].split('/');
const params = () => new URLSearchParams(location.hash.split('?')[1] || '');
const ver = () => {
  const n = new URLSearchParams(location.search).get('v');
  return ['0', '1', '2'].includes(n) ? Number(n) : 2;
};
let payPrices;
let afterLogin = '';
let timer;

function notify(s) {
  $('#notice').textContent = s;
  $('#notice').classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(() => $('#notice').classList.remove('show'), 4500);
}

function go(route) {
  if (location.hash === '#' + route) {
    render();
  } else location.hash = route;
}

function head(s) {
  const u = db.me(s);
  const v = ver();
  const [route] = path();
  const item = (r, t) => link(r, t, route === r ? 'active' : '');
  $('#header').innerHTML = `
      <div class="bar">
        <a class="brand" href="#home">
          <i aria-hidden="true">❧</i>
          Alpha
          <em>Books</em>
        </a>
        <nav aria-label="Điều hướng">
          ${item('home', 'Trang chủ')}
          ${item('catalog', 'Tủ sách')}
          ${v >= 2 && u?.role === 'customer' ? item('orders', 'Đơn của tôi') : ''}
          ${v >= 2 && u?.role === 'admin' ? item('admin', 'Quản trị') : ''}
        </nav>
        <div class="tools">${item(u ? 'profile' : 'login', u ? 'Tài khoản' : 'Đăng nhập')}${v >= 1 ? item('cart', 'Giỏ sách <b>' + Object.values(db.cart(s)).reduce((a, n) => a + n, 0) + '</b>') : ''}</div>
      </div>
    `;
  $('#version').value = v;
}

function cards(books) {
  return `<div class="grid">${books.map(b => `
        <article class="card">
          <a class="jacket" href="#book/${b.id}">${pic(b)}</a>
          <small>${esc(b.category)} · ${stock(b)}</small>
          <h3>${link('book/' + b.id, esc(b.title))}</h3>
          <div class="author">${esc(b.author)}</div>
          <strong>${money(b.price)}</strong>
        </article>
      `).join('')}</div>`;
}

function home(s) {
  const list = db.visible(s);
  return `
      <section class="hero">
        <div class="intro">
          <div class="eyebrow">HIỆU SÁCH ALPHA</div>
          <h1>
            Gặp nhau
            <br>
            <em>qua trang sách.</em>
          </h1>
          <p>Từ những miền đất xa đến câu chuyện ngay bên thềm nhà. Chọn một cuốn cho riêng bạn.</p>
          ${link('catalog', 'Khám phá tủ sách &nbsp; →', 'primary')}
        </div>
        <div class="still" aria-hidden="true">
          <div class="sun"></div>
          ${list.slice(0, 2).map((b, i) => `<img class="hero-book h${i}" src="${b.cover}" alt="">`).join('')}
        </div>
      </section>
      <div class="section-title">
        <div>
          <div class="eyebrow">TUYỂN CHỌN ALPHA</div>
          <h2>Sách trên kệ</h2>
        </div>
        ${link('catalog', 'Xem tất cả →', 'textlink')}
      </div>
      ${cards(list.slice(0, 4))}
    `;
}

function catalog(s) {
  const f = Object.fromEntries(params());
  const filtered = db.visible(s, ver() >= 1 ? f : {});
  return `
      <div class="eyebrow">ALPHA BOOKS</div>
      <h1>Tủ sách</h1>
      ${ver() >= 1 ? `
        <form id="filters" class="filters">
          ${field('Từ khóa', 'q', f.q, 'search', 'placeholder="Tên sách hoặc tác giả"')}
          <label>
            Danh mục
            <select name="category">
              ${option('', f.category, 'Tất cả danh mục')}
              ${db.categories.map(c => option(c, f.category)).join('')}
            </select>
          </label>
          ${field('Giá từ (₫)', 'low', f.low, 'number', 'min="0" placeholder="0"')}
          ${field('Đến giá (₫)', 'high', f.high, 'number', 'min="0" placeholder="Tối đa"')}
          ${btn('Tìm sách')}
          ${link('catalog', 'Xóa lọc', 'textlink')}
        </form>
      ` : ''}
      <p class="muted">${filtered.length} đầu sách</p>
      ${filtered.length ? cards(filtered) : empty('Chưa tìm thấy sách phù hợp.', 'catalog', 'Xem toàn bộ sách')}
    `;
}

function detail(s, id) {
  const b = db.visible(s).find(x => x.id === id);
  if (!b) {
    return empty('Cuốn sách này hiện không được mở bán.');
  }
  return `
      ${link('catalog', '← Tủ sách', 'back')}
      <section class="detail">
        <div class="jacket">${pic(b)}</div>
        <div>
          <div class="eyebrow">${esc(b.category)}</div>
          <h1>${esc(b.title)}</h1>
          <p class="author">${esc(b.author)}</p>
          <h2>${money(b.price)}</h2>
          <small>${stock(b)}</small>
          <p>${esc(b.description)}</p>
          ${ver() >= 1 ? `
        <button class="primary" data-act="add" data-id="${id}" ${b.stock ? '' : 'disabled'}>Thêm vào giỏ</button>
      ` : ''}
        </div>
      </section>
    `;
}

function auth(reg) {
  return `
      <div class="panel narrow">
        <div class="eyebrow">TÀI KHOẢN BẠN ĐỌC</div>
        <h1>${reg ? 'Đăng ký' : 'Đăng nhập'}</h1>
        <form id="${reg ? 'register' : 'login'}">
          ${reg ? field('Họ tên', 'name') : ''}
          ${field('Email', 'email', '', 'email')}
          ${field(reg ? 'Mật khẩu (từ 8 ký tự)' : 'Mật khẩu', 'pass', '', 'password', reg ? 'required minlength="8" autocomplete="new-password"' : 'required autocomplete="current-password"')}
          ${btn(reg ? 'Tạo tài khoản' : 'Đăng nhập')}
        </form>
        <p>${reg ? link('login', 'Đã có tài khoản? Đăng nhập') : link('register', 'Bạn đọc mới? Tạo tài khoản')}</p>
      </div>
    `;
}

const delivery = u => field('Họ tên', 'name', u.name) + field('Điện thoại', 'phone', u.phone, 'tel', 'required pattern="0[0-9]{9}" placeholder="Ví dụ 0900000001"') + field('Địa chỉ', 'address', u.address);

function profile(u) {
  return `
      <section class="panel narrow">
        <div class="eyebrow">${u.role === 'admin' ? 'QUẢN TRỊ VIÊN' : 'BẠN ĐỌC'}</div>
        <h1>Tài khoản</h1>
        <p>${esc(u.email)}</p>
        <form id="profile">
          ${delivery(u)}
          ${btn('Lưu thông tin')}
        </form>
        <div class="actions">${u.role === 'admin' && ver() >= 2 ? link('admin', 'Mở quản trị', 'textlink') : ''}${button('logout', 'Đăng xuất', '', 'quiet')}</div>
      </section>
    `;
}

function lines(items) {
  return `<div class="lines">${items.map(x => `<div><span>${esc(x.title)} × ${x.qty}</span><b>${money(x.qty * x.price)}</b></div>`).join('')}</div>`;
}

function basket(s) {
  const c = db.cart(s);
  const ids = Object.keys(c);
  if (!ids.length) {
    return '<h1>Giỏ sách</h1>' + empty('Giỏ sách của bạn đang trống.');
  }
  let total = 0;
  let bad = false;
  return `
      <h1>Giỏ sách</h1>
      <section class="panel">
        ${ids.map(id => {
    const b = s.books.find(x => x.id === id);
    const n = c[id];
    total += n * b.price;
    bad ||= b.hidden || b.stock < n;
    return `
        <div class="cartrow">
          ${pic(b)}
          <div>
            <h3>${esc(b.title)}</h3>
            <small>${money(b.price)}${b.hidden || b.stock < n ? ' · Vui lòng cập nhật hoặc xóa sách' : ''}</small>
          </div>
          <div class="stepper">
            <button aria-label="Giảm số lượng" data-act="minus" data-id="${id}" ${n === 1 ? 'disabled' : ''}>−</button>
            <span>${n}</span>
            <button aria-label="Tăng số lượng" data-act="plus" data-id="${id}" ${n >= b.stock ? 'disabled' : ''}>+</button>
          </div>
          <b>${money(b.price * n)}</b>
          ${button('remove', 'Xóa', id, 'quiet')}
        </div>
      `;
  }).join('')}
        <div class="total">
          <span>Tổng tiền</span>
          <b>${money(total)}</b>
        </div>
        ${bad ? 'Vui lòng cập nhật giỏ trước khi đặt.' : db.me(s)?.role === 'admin' ? 'Hãy dùng tài khoản khách để đặt hàng.' : button('buy', 'Tiến hành đặt hàng', '', 'primary')}
      </section>
    `;
}

function pay(s, u) {
  const c = db.cart(s);
  if (!Object.keys(c).length) {
    return empty('Giỏ sách đang trống.');
  }
  const items = Object.entries(c).map(([id, qty]) => ({
    ...s.books.find(b => b.id === id),
    qty
  }));
  payPrices = Object.fromEntries(items.map(b => [b.id, b.price]));
  return `
      <h1>Xác nhận đơn hàng</h1>
      <div class="split">
        <form class="panel" id="pay">
          <h2>Thông tin nhận sách</h2>
          ${delivery(u)}
          <label>
            Ghi chú (tùy chọn)
            <textarea name="note"></textarea>
          </label>
          ${btn('Xác nhận đặt hàng')}
        </form>
        <section class="panel">
          <h2>Đơn sách</h2>
          ${lines(items)}
          <div class="total">
            <span>Tổng tiền</span>
            <b>${money(items.reduce((a, b) => a + b.price * b.qty, 0))}</b>
          </div>
          <p class="muted">Thanh toán khi nhận hàng · Đơn minh họa</p>
        </section>
      </div>
    `;
}

function orderCard(o, admin) {
  return `
      <article class="panel order">
        <header>
          <h3>${esc(o.id)}</h3>
          <span class="tag">${db.stages[o.stage]}</span>
        </header>
        <small>${new Date(o.date).toLocaleString('vi-VN')}</small>
        ${lines(o.items)}
        <div class="total">
          Tổng tiền
          <b>${money(o.total)}</b>
        </div>
        <p>${esc(o.delivery.name)} · ${esc(o.delivery.phone)}<br>${esc(o.delivery.address)}${o.note ? '<br>Ghi chú: ' + esc(o.note) : ''}</p>
        ${admin && o.stage < 3 ? button('advance', 'Chuyển sang “' + db.stages[o.stage + 1] + '”', o.id + '|' + (o.stage + 1), 'primary') : ''}
      </article>
    `;
}

function adminBooks(s) {
  return `
      <h1>Quản trị hiệu sách</h1>
      <div class="tabs">${link('admin', 'Danh mục sách', 'on')}${link('manage-orders', 'Đơn hàng')} ${link('edit', '+ Thêm sách', 'primary')}</div>
      <div class="panel">${s.books.map(b => `
        <div class="adminrow">
          ${pic(b)}
          <div>
            <h3>${esc(b.title)}</h3>
            <small>${esc(b.author)} · ${money(b.price)} · ${b.hidden ? 'Đã ẩn' : stock(b)}</small>
          </div>
          <div class="actions">${link('edit/' + b.id, 'Sửa', 'quiet')}${b.hidden ? '' : button('hide', 'Ẩn sách', b.id, 'quiet')}</div>
        </div>
      `).join('')}</div>
    `;
}

function editor(s, id) {
  const b = id ? s.books.find(x => x.id === id) : {};
  if (!b) {
    return empty('Không tìm thấy sách.');
  }
  return `
      ${link('admin', '← Quản trị', 'back')}
      <div class="panel narrow">
        <h1>${id ? 'Sửa sách' : 'Thêm sách'}</h1>
        <form id="edit" data-id="${id || ''}">
          ${field('Tên sách', 'title', b.title)}
          ${field('Tác giả', 'author', b.author)}
          <label>
            Danh mục
            <select name="category">
              ${db.categories.map(c => option(c, b.category)).join('')}
            </select>
          </label>
          ${field('Giá bán (₫)', 'price', b.price, 'number', 'required min="1" max="1000000000"')}
          ${field('Số lượng còn bán', 'stock', b.stock ?? 1, 'number', 'required min="0" max="100000"')}
          <label>
            Bìa minh họa
            <select name="cover">
              ${Array.from({
    length: 8
  }, (_, i) => option('assets/b' + (i + 1) + '.webp', b.cover, 'Mẫu ' + (i + 1))).join('')}
            </select>
          </label>
          <label>
            Mô tả
            <textarea name="description" required>${esc(b.description)}</textarea>
          </label>
          ${btn('Lưu sách')}
        </form>
      </div>
    `;
}

function page(s) {
  const [r, id] = path();
  const u = db.me(s);
  const v = ver();
  switch (r) {
    case '':
    case 'home':
      return home(s);
    case 'catalog':
      return catalog(s);
    case 'book':
      return detail(s, id);
    case 'login':
    case 'register':
      return u ? profile(u) : auth(r === 'register');
    case 'profile':
      return u ? profile(u) : auth(false);
    case 'cart':
      if (v >= 1) {
        return basket(s);
      }
      break;
    case 'checkout':
      if (v >= 1) {
        return !u ? auth(false) : u.role === 'customer' ? pay(s, u) : empty('Chức năng dành cho khách hàng.');
      }
      break;
    case 'success':
      if (v >= 1 && u) {
        const o = db.orders(s).find(x => x.id === id);
        if (o) {
          return '<h1>Đã nhận đơn sách</h1>' + orderCard(o, false) + link('catalog', 'Tiếp tục xem sách', 'primary');
        }
      }
      break;
    case 'orders':
      if (v === 2 && u?.role === 'customer') {
        const os = db.orders(s);
        return '<h1>Đơn của tôi</h1>' + (os.length ? os.map(o => orderCard(o, false)).join('') : empty('Bạn chưa đặt đơn nào.'));
      }
      break;
    case 'admin':
    case 'edit':
    case 'manage-orders':
      if (v === 2 && u?.role === 'admin') {
        if (r === 'admin') {
          return adminBooks(s);
        }
        if (r === 'edit') {
          return editor(s, id);
        }
        const os = db.orders(s);
        return link('admin', '← Quản trị', 'back') + '<h1>Quản lý đơn hàng</h1>' + (os.length ? os.map(o => orderCard(o, true)).join('') : empty('Chưa có đơn hàng.', 'admin', 'Về quản trị'));
      }
      break;
  }
  return empty('Trang này chưa khả dụng với phiên bản hoặc tài khoản hiện tại.');
}

function render() {
  const s = db.read();
  head(s);
  $('#main').innerHTML = page(s);
  document.title = ($('#main h1')?.textContent || 'Hiệu sách') + ' · Alpha Books';
}

document.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target;
  const v = Object.fromEntries(new FormData(f));
  const b = f.querySelector('[type="submit"]');
  if (b) {
    b.disabled = true;
  }
  try {
    switch (f.id) {
      case 'register':
        await db.register(v);
        go('login');
        notify('Đã tạo tài khoản. Bạn có thể đăng nhập.');
        break;
      case 'login':
        await db.login(v.email, v.pass);
        if (ver() >= 1) {
          await db.adoptGuest();
        }
        go(db.me().role === 'admin' && ver() === 2 ? 'admin' : afterLogin || 'profile');
        afterLogin = '';
        notify('Đã đăng nhập.');
        break;
      case 'profile':
        await db.profile(v);
        render();
        notify('Đã lưu thông tin.');
        break;
      case 'filters':
        if (v.low && v.high && Number(v.low) > Number(v.high)) {
          throw Error('Giá tối đa phải lớn hơn hoặc bằng giá tối thiểu.');
        }
        go('catalog?' + new URLSearchParams(v));
        break;
      case 'edit':
        await db.editBook(f.dataset.id, v);
        go('admin');
        notify('Đã lưu sách.');
        break;
      case 'pay':
        {
          const o = await db.checkout({
            ...v,
            prices: payPrices
          });
          go('success/' + o.id);
          break;
        }
    }
  } catch (err) {
    notify(err.message);
  } finally {
    if (b) {
      b.disabled = false;
    }
  }
});

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]');
  if (!b) {
    return;
  }
  const a = b.dataset.act;
  const id = b.dataset.id;
  b.disabled = true;
  try {
    switch (a) {
      case 'logout':
        db.logout();
        afterLogin = '';
        go('home');
        notify('Đã đăng xuất.');
        break;
      case 'add':
      case 'plus':
        await db.quantity(id, 1, 'add');
        render();
        notify('Đã cập nhật giỏ sách.');
        break;
      case 'minus':
        await db.quantity(id, db.cart(db.read())[id] - 1);
        render();
        break;
      case 'remove':
        await db.quantity(id, 0, 'remove');
        render();
        break;
      case 'buy':
        if (db.me()) {
          go('checkout');
        } else {
          afterLogin = 'checkout';
          go('login');
          notify('Đăng nhập để đặt sách.');
        }
        break;
      case 'hide':
        if (confirm('Ẩn cuốn sách này khỏi tủ sách công khai?')) {
          await db.hideBook(id);
          render();
          notify('Đã ẩn sách.');
        }
        break;
      case 'advance':
        {
          const [code, stage] = id.split('|');
          await db.advance(code, Number(stage));
          render();
          notify('Đã cập nhật trạng thái đơn.');
          break;
        }
    }
  } catch (err) {
    notify(err.message);
  } finally {
    b.disabled = false;
  }
});

$('#version').onchange = e => {
  location.href = '?v=' + e.target.value + '#home';
};

window.addEventListener('hashchange', () => {
  render();
  window.scrollTo(0, 0);
});

window.addEventListener('storage', e => {
  if (e.key === db.KEY) {
    render();
  }
});

try {
  await db.init();
  render();
} catch (err) {
  $('#main').textContent = 'Không thể mở dữ liệu. Hãy chạy website tại http://127.0.0.1:4173 và cho phép trình duyệt lưu dữ liệu.';
  console.error(err);
}
