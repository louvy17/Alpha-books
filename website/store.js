
import { books } from './seed.js';

export const KEY = 'anpha.books.v1';
const SESSION = 'anpha.session.v1';

export const categories = ['Văn học', 'Tản văn', 'Kỹ năng', 'Du ký'];
export const stages = ['Chờ xác nhận', 'Đã xác nhận', 'Đang giao', 'Hoàn tất'];

const id = () => crypto.randomUUID();
const trim = x => String(x ?? '').trim();
const emailKey = x => trim(x).toLowerCase();

const fail = msg => {
  throw new Error(msg);
};

const validPhone = x => /^0\d{9}$/.test(x);
const enc = new TextEncoder();

async function digest(pass, salt) {
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(pass),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const bits = await crypto.subtle.deriveBits({
    name: 'PBKDF2',
    salt: enc.encode(salt),
    iterations: 100000,
    hash: 'SHA-256'
  }, key, 256);

  return Array.from(
    new Uint8Array(bits),
    n => n.toString(16).padStart(2, '0')
  ).join('');
}

function exclusive(fn) {
  return navigator.locks ? navigator.locks.request(KEY, fn) : fn();
}

export async function init() {
  await exclusive(async () => {
    const adminEmail = 'admin@vietng.com';
    const adminPassword = 'admin1234';
    const saved = localStorage.getItem(KEY);

    if (saved) {
      const data = JSON.parse(saved);
      const admin = data.users.find(user => user.role === 'admin');
      const oldEmails = ['admin@anpha.test', 'admin@vietng.test'];

      if (admin && oldEmails.includes(admin.email)) {
        if (data.users.some(user => user.id !== admin.id && user.email === adminEmail)) {
          throw new Error('Email admin@vietng.com đã thuộc tài khoản khác.');
        }

        admin.email = adminEmail;
        admin.salt = id();
        admin.hash = await digest(adminPassword, admin.salt);
        admin.passwordRevision = id();

        localStorage.setItem(KEY, JSON.stringify(data));

        if (sessionStorage.getItem(SESSION) === admin.id) {
          logout();
        }
      }

      return;
    }

    const accounts = [
      ['customer', 'khach@alpha.test', 'Bạn đọc Alpha', 'Anpha2026!'],
      ['admin', adminEmail, 'Quản trị Alpha', adminPassword]
    ];

    const users = [];

    for (const [role, email, name, password] of accounts) {
      const salt = id();

      users.push({
        id: role,
        role,
        email,
        name,
        phone: '',
        address: '',
        salt,
        hash: await digest(password, salt)
      });
    }

    localStorage.setItem(KEY, JSON.stringify({
      users,
      books: structuredClone(books),
      carts: {},
      orders: []
    }));
  });
}

export const read = () => JSON.parse(localStorage.getItem(KEY));

export const me = (s = read()) =>
  s.users.find(u => u.id === sessionStorage.getItem(SESSION));

export function logout() {
  sessionStorage.removeItem(SESSION);
}

function mutate(fn) {
  return exclusive(() => {
    const s = read();
    const result = fn(s);
    localStorage.setItem(KEY, JSON.stringify(s));
    return result;
  });
}

function need(s, role) {
  const u = me(s);

  if (!u || role && u.role !== role) {
    fail('Bạn chưa có quyền thực hiện thao tác này.');
  }

  return u;
}

export async function register(v) {
  const name = trim(v.name);
  const email = emailKey(v.email);

  if (!name || !/^\S+@[^\s@]+\.[^\s@]+$/.test(email)
      || email.split('@').length !== 2
      || String(v.pass ?? '').length < 8) {
    fail('Nhập họ tên, email hợp lệ và mật khẩu từ 8 ký tự.');
  }

  const salt = id();
  const hash = await digest(v.pass, salt);

  await mutate(s => {
    if (s.users.some(u => u.email === email)) {
      fail('Email này đã được đăng ký.');
    }

    s.users.push({
      id: id(),
      role: 'customer',
      name,
      email,
      phone: '',
      address: '',
      salt,
      hash
    });
  });
}

export async function login(email, pass) {
  const u = read().users.find(x => x.email === emailKey(email));

  if (!u || (await digest(pass, u.salt)) !== u.hash) {
    fail('Email hoặc mật khẩu chưa đúng.');
  }

  sessionStorage.setItem(SESSION, u.id);
}

export function profile(v) {
  return mutate(s => {
    const u = need(s);

    const {
      name,
      phone,
      address
    } = shipping(v);

    Object.assign(u, {
      name,
      phone,
      address
    });
  });
}

function shipping(v) {
  const name = trim(v.name);
  const phone = trim(v.phone);
  const address = trim(v.address);

  if (!name || !validPhone(phone) || !address) {
    fail('Nhập tên, địa chỉ và số điện thoại 10 chữ số bắt đầu bằng 0.');
  }

  return {
    name,
    phone,
    address
  };
}

const normalize = x => trim(x)
  .normalize('NFD')
  .replace(/\p{M}/gu, '')
  .toLowerCase()
  .replaceAll('đ', 'd');

export function visible(s, filters = {}) {
  const {
    q = '',
    category = '',
    low = '',
    high = ''
  } = filters;

  const query = normalize(q);

  return s.books.filter(book => {
    const matchesQuery = !query || [book.title, book.author].some(text =>
      normalize(text).includes(query)
    );

    return !book.hidden
      && matchesQuery
      && (!category || book.category === category)
      && (low === '' || book.price >= Number(low))
      && (high === '' || book.price <= Number(high));
  });
}

function cartKey(s) {
  return me(s)?.id || 'guest';
}

export function cart(s) {
  return s.carts[cartKey(s)] || {};
}

export function adoptGuest() {
  return mutate(s => {
    const u = need(s);

    if (u.role !== 'customer') {
      return;
    }

    const target = s.carts[u.id] ??= {};

    for (const [bookId, qty] of Object.entries(s.carts.guest || {})) {
      const b = s.books.find(x => x.id === bookId);

      if (b && !b.hidden && b.stock > 0) {
        target[bookId] = Math.min(
          b.stock,
          (target[bookId] || 0) + qty
        );
      }
    }

    delete s.carts.guest;
  });
}

export function quantity(bookId, n, mode = 'set') {
  return mutate(s => {
    const c = s.carts[cartKey(s)] ??= {};

    if (mode === 'remove') {
      delete c[bookId];
      return;
    }

    const b = s.books.find(x => x.id === bookId && !x.hidden);
    const next = mode === 'add' ? (c[bookId] || 0) + n : n;

    if (!b || !Number.isSafeInteger(next) || next < 1 || next > b.stock) {
      fail('Số lượng phải từ 1 đến số sách còn bán.');
    }

    c[bookId] = next;
  });
}

export function checkout(v) {
  return mutate(s => {
    const u = need(s, 'customer');
    const delivery = shipping(v);
    const c = cart(s);
    const items = [];

    for (const [bookId, qty] of Object.entries(c)) {
      const b = s.books.find(x => x.id === bookId);

      if (!b || b.hidden || !Number.isInteger(qty) || qty < 1 || qty > b.stock) {
        fail('Giỏ có sách không còn đủ hàng. Vui lòng cập nhật giỏ.');
      }

      if (v.prices && v.prices[bookId] !== b.price) {
        fail('Giá sách đã thay đổi. Mở lại giỏ để kiểm tra tổng tiền.');
      }

      items.push({
        bookId,
        title: b.title,
        qty,
        price: b.price
      });
    }

    if (!items.length) {
      fail('Giỏ hàng đang trống.');
    }

    for (const line of items) {
      s.books.find(b => b.id === line.bookId).stock -= line.qty;
    }

    const order = {
      id: 'AP-' + id().slice(0, 8).toUpperCase(),
      userId: u.id,
      date: new Date().toISOString(),
      stage: 0,
      delivery,
      note: trim(v.note),
      items,
      total: items.reduce((a, x) => a + x.price * x.qty, 0)
    };

    if (s.orders.some(o => o.id === order.id)) {
      fail('Mã đơn bị trùng. Vui lòng xác nhận lại.');
    }

    s.orders.unshift(order);
    delete s.carts[u.id];

    return order;
  });
}

export function orders(s) {
  const u = need(s);

  return s.orders.filter(o =>
    u.role === 'admin' || o.userId === u.id
  );
}

export function editBook(bookId, v) {
  return mutate(s => {
    need(s, 'admin');

    const price = Number(v.price);
    const stock = Number(v.stock);
    const title = trim(v.title);
    const author = trim(v.author);
    const description = trim(v.description);

    const validPrice = trim(v.price)
      && Number.isSafeInteger(price)
      && price >= 1
      && price <= 1e9;

    const validStock = trim(v.stock)
      && Number.isInteger(stock)
      && stock >= 0
      && stock <= 1e5;

    const validCover = /^assets\/b[1-8]\.webp$/.test(v.cover);

    if (!title || !author || !description || !categories.includes(v.category)
        || !validPrice || !validStock || !validCover) {
      fail('Vui lòng kiểm tra thông tin sách, giá và số lượng.');
    }

    let b;

    if (bookId) {
      b = s.books.find(x => x.id === bookId);

      if (!b) {
        fail('Không tìm thấy sách.');
      }
    } else {
      b = {
        id: id(),
        hidden: false
      };

      s.books.push(b);
    }

    Object.assign(b, {
      title,
      author,
      description,
      price,
      stock,
      category: v.category,
      cover: v.cover
    });

    return b.id;
  });
}

export function hideBook(bookId) {
  return mutate(s => {
    need(s, 'admin');

    const b = s.books.find(x => x.id === bookId);

    if (!b) {
      fail('Không tìm thấy sách.');
    }

    b.hidden = true;
  });
}

export function advance(orderId, target) {
  return mutate(s => {
    need(s, 'admin');

    const o = s.orders.find(x => x.id === orderId);

    if (!o || target !== o.stage + 1 || target >= stages.length) {
      fail('Chỉ được chuyển sang trạng thái kế tiếp.');
    }

    o.stage = target;
  });
}
