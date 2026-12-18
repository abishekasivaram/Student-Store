import { useEffect, useMemo, useState } from 'react'

type Product = { id:number; name:string; category:string; price:number; stock:number; description:string; image:string }
type CartItem = { product:Product; quantity:number }
type Order = { id:number; total:number; delivery_date:string; items:{product_name:string; quantity:number; unit_price:number}[] }
const API = 'http://localhost:8000/api'
const categories = ['All', 'Notebooks', 'Pens and stationery', 'College bags', 'Calculators', 'Study accessories', 'Desk organisers']
const money = (n:number) => `₹${n.toLocaleString('en-IN')}`

export default function App() {
  const [student, setStudent] = useState(() => localStorage.getItem('studentName') || '')
  const [loginName, setLoginName] = useState('')
  const [loginEmail, setLoginEmail] = useState('')
  const [products, setProducts] = useState<Product[]>([])
  const [shopAll, setShopAll] = useState(() => window.location.hash === '#shop-all')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All')
  const [cart, setCart] = useState<CartItem[]>([])
  const [drawer, setDrawer] = useState(false)
  const [cartOpen, setCartOpen] = useState(false)
  const [selected, setSelected] = useState<Product | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [notice, setNotice] = useState('')
  const [checkout, setCheckout] = useState(false)
  const [addressMode, setAddressMode] = useState<'saved'|'new'>('saved')
  const [address, setAddress] = useState(() => localStorage.getItem('studentAddress') || '')
  const [newAddress, setNewAddress] = useState('')
  const [phone, setPhone] = useState('')
  const [order, setOrder] = useState<Order | null>(null)
  const [loading, setLoading] = useState(true)
  const total = useMemo(() => cart.reduce((sum,item) => sum + item.product.price * item.quantity, 0), [cart])

  async function loadProducts(search=query, filter=category) {
    setLoading(true)
    try {
      const params = new URLSearchParams({q:search, category:filter})
      const response = await fetch(`${API}/products?${params}`)
      if (!response.ok) throw new Error('Catalog request failed')
      setProducts(await response.json())
    } catch { setNotice('Could not connect to the store. Start the Python API and refresh.') }
    finally { setLoading(false) }
  }
  useEffect(() => { void loadProducts('', 'All') }, [])
  useEffect(() => { const timer = setTimeout(() => { if (student) void loadProducts(query, category) }, 180); return () => clearTimeout(timer) }, [query, category, student])
  useEffect(() => { const syncShopAll = () => setShopAll(window.location.hash === '#shop-all'); window.addEventListener('hashchange', syncShopAll); return () => window.removeEventListener('hashchange', syncShopAll) }, [])
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(''), 3500); return () => clearTimeout(timer) }, [notice])

  function signIn(event:React.FormEvent) {
    event.preventDefault()
    if (!loginName.trim() || !loginEmail.includes('@')) { setNotice('Enter your name and a valid email to continue.'); return }
    localStorage.setItem('studentName', loginName.trim()); localStorage.setItem('studentEmail', loginEmail.trim())
    setStudent(loginName.trim())
  }
  function addToCart(product:Product, qty:number) {
    setCart(current => {
      const existing = current.find(item => item.product.id === product.id)
      const next = existing ? existing.quantity + qty : qty
      if (next > product.stock) { setNotice(`Only ${product.stock} ${product.name} available.`); return current }
      setNotice(`${product.name} added to your bag.`)
      return existing ? current.map(item => item.product.id === product.id ? {...item, quantity:next} : item) : [...current, {product, quantity:qty}]
    })
    setSelected(null)
  }
  function updateQty(id:number, qty:number) {
    const item = cart.find(x => x.product.id === id)
    if (!item) return
    if (qty > item.product.stock) { setNotice(`Only ${item.product.stock} ${item.product.name} available.`); return }
    setCart(current => qty <= 0 ? current.filter(x => x.product.id !== id) : current.map(x => x.product.id === id ? {...x, quantity:qty} : x))
  }
  async function placeOrder(event:React.FormEvent) {
    event.preventDefault()
    const finalAddress = addressMode === 'saved' ? address : newAddress.trim()
    if (!finalAddress) { setNotice('Add a delivery address to continue.'); return }
    try {
      const response = await fetch(`${API}/orders`, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({customer:student,email:localStorage.getItem('studentEmail'),phone,address:finalAddress,items:cart.map(item => ({product_id:item.product.id,quantity:item.quantity}))})})
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Could not place your order.')
      setOrder(body); setCart([]); setCheckout(false); setCartOpen(false)
      if (addressMode === 'new') { setAddress(finalAddress); localStorage.setItem('studentAddress', finalAddress) }
      await loadProducts(query, category)
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not place your order.') }
  }

  if (!student) return <main className="login-page"><div className="login-art"><div className="brand"><span className="brand-mark">c.</span> campus cart</div><div className="art-copy"><p className="eyebrow">MADE FOR YOUR NEXT BIG IDEA</p><h1>Everything for<br/>the <em>study</em> in you.</h1><p>Good tools make great days. Find your campus essentials, all in one place.</p><div className="art-doodle">📚　✏️　☕</div></div><span className="art-note">YOUR CAMPUS, YOUR CART.</span></div><form className="login-form" onSubmit={signIn}><span className="mini-mark">✳</span><p className="eyebrow">WELCOME TO CAMPUS CART</p><h2>Your study life,<br/>well stocked.</h2><p className="muted">Sign in to browse student-favorite essentials.</p><label>Your name<input value={loginName} onChange={e=>setLoginName(e.target.value)} placeholder="e.g. Sam Patel" required /></label><label>College email<input type="email" value={loginEmail} onChange={e=>setLoginEmail(e.target.value)} placeholder="you@college.edu" required /></label><button className="primary wide">Enter the store <span>→</span></button><small>Demo sign-in. No password needed.</small></form></main>

  return <div className="app-shell">
    <header className="topbar"><button className="brand-button" onClick={()=>{setOrder(null);setCartOpen(false);setShopAll(false);window.location.hash='home'}}><span className="brand-mark">c.</span><span>campus cart</span></button><nav className="top-nav"><a href="#shop-all" onClick={()=>setShopAll(true)}>Shop all</a><a href="#popular" onClick={()=>{setShopAll(false);setTimeout(()=>document.getElementById('popular')?.scrollIntoView({behavior:'smooth'}),0)}}>Student picks</a></nav><div className="top-actions"><button className="icon-button search-shortcut" onClick={()=>{setShopAll(true);window.location.hash='shop-all';setTimeout(()=>document.getElementById('search')?.focus(),0)}} aria-label="Search">⌕</button><button className="profile-chip" onClick={()=>setDrawer(true)}><span className="avatar">{student.slice(0,1).toUpperCase()}</span><span>{student.split(' ')[0]}</span><span className="chevron">⌄</span></button><button className="bag-button" onClick={()=>setCartOpen(true)}>Bag <span>{cart.reduce((n,i)=>n+i.quantity,0)}</span></button></div></header>
    <main>
      {order ? <section className="confirmation"><div className="checkmark">✓</div><p className="eyebrow">ORDER CC-{String(order.id).padStart(5,'0')}</p><h1>You're all set,<br/><em>{student.split(' ')[0]}.</em></h1><p className="muted">Your study essentials are on their way. We’ll see you soon.</p><div className="confirm-card"><div><span>EXPECTED DELIVERY</span><strong>{new Date(`${order.delivery_date}T12:00:00`).toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'long'})}</strong></div><div><span>ORDER TOTAL</span><strong>{money(order.total)}</strong></div></div><div className="confirm-items">{order.items.map((item,i)=><div key={i}><span>{item.product_name} <small>× {item.quantity}</small></span><b>{money(item.unit_price*item.quantity)}</b></div>)}</div><button className="primary" onClick={()=>setOrder(null)}>Continue shopping <span>→</span></button></section> : <>
        {!shopAll && <>
        <section className="hero"><div className="hero-copy"><div className="hero-tag"><span>✳</span> THE SEMESTER STARTS HERE</div><h1>Good things<br/>for <em>big plans.</em></h1><p>Little essentials, big study energy.<br/>Make this semester your best one yet.</p><a className="primary hero-cta" href="#shop">Shop student picks <span>→</span></a><div className="hero-proof"><div className="proof-avatars"><i>R</i><i>A</i><i>M</i></div><span><b>2,400+</b> students stocked up</span></div></div><div className="hero-visual"><div className="sun-shape"></div><div className="hero-product notebook">✦<small>NOTES FOR<br/>WHAT'S NEXT</small></div><div className="hero-product pencil">✎</div><div className="hero-product bag">🎒</div><div className="visual-sticker">STUDY<br/>HAPPY <b>✳</b></div><div className="hero-caption">YOUR DESK, BUT BETTER <span>↗</span></div></div></section>
        <section className="benefits"><div><span>✦</span><p><b>Student-friendly prices</b><small>Good stuff, easy on your budget.</small></p></div><div><span>↗</span><p><b>Campus-ready essentials</b><small>Picked for the way you study.</small></p></div><div><span>♡</span><p><b>Made for everyday wins</b><small>Little upgrades, every day.</small></p></div></section>
        <section className="shop-section" id="shop"><div className="section-heading"><div><p className="eyebrow">THE GOOD STUFF</p><h2 id="popular">Student favorites<span>.</span></h2><p className="muted">The things making it into everyone's study setup.</p></div><a className="text-link" href="#shop-all" onClick={()=>setShopAll(true)}>Explore all <span>↗</span></a></div><div className="popular-grid">{products.slice(0,4).map((p,i)=><ProductCard key={p.id} product={p} badge={['BESTSELLER','CAMPUS PICK','STUDY FAVORITE','DESK UPGRADE'][i]} onSelect={()=>{setSelected(p);setQuantity(1)}} onAdd={()=>addToCart(p,1)} />)}</div></section>
        </>}
        <section className="catalog-section" id="shop-all"><div className="section-heading catalog-heading"><div><p className="eyebrow">{shopAll?'THE FULL COLLECTION':'FIND YOUR NEXT FAVORITE'}</p><h2>{shopAll?'Shop all products':'Shop the essentials'}<span>.</span></h2></div><label className="search-box"><span>⌕</span><input id="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search notebooks, calculators..."/><kbd>⌘ K</kbd></label></div><div className="filters">{categories.map(c=><button className={category===c?'filter active':'filter'} key={c} onClick={()=>setCategory(c)}>{c}</button>)}</div>{loading?<div className="empty-state">Finding your favorites…</div>:products.length?<div className="product-grid">{products.map(p=><ProductCard key={p.id} product={p} onSelect={()=>{setSelected(p);setQuantity(1)}} onAdd={()=>addToCart(p,1)} />)}</div>:<div className="empty-state">No products found. Try another search or category.</div>}</section>
      </>}
    </main>
    <footer><div className="brand"><span className="brand-mark">c.</span> campus cart</div><span>For your campus days and everything after.</span><span>© 2026 Campus Cart</span></footer>

    {drawer&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setDrawer(false)}}><aside className="side-drawer"><button className="close" onClick={()=>setDrawer(false)}>×</button><div className="drawer-profile"><span className="avatar large">{student.slice(0,1).toUpperCase()}</span><p className="eyebrow">YOUR STUDENT PROFILE</p><h3>{student}</h3><small>{localStorage.getItem('studentEmail')}</small></div><nav className="drawer-nav"><a href="#shop" onClick={()=>setDrawer(false)}>✳ <span>Shop essentials</span> <b>→</b></a><button onClick={()=>{setDrawer(false);setCartOpen(true)}}>♧ <span>Your shopping bag</span><b>{cart.length}</b></button><a href="#popular" onClick={()=>setDrawer(false)}>♡ <span>Student favorites</span><b>→</b></a></nav><div className="saved-address"><p className="eyebrow">DEFAULT DELIVERY ADDRESS</p>{address?<p>{address}</p>:<p className="muted">No address saved yet. Add one at checkout.</p>}</div><button className="signout" onClick={()=>{localStorage.removeItem('studentName');localStorage.removeItem('studentEmail');setStudent('');setDrawer(false)}}>↪ <span>Sign out</span></button></aside></div>}
    {cartOpen&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget){setCartOpen(false);setCheckout(false)}}}><aside className="cart-panel"><div className="panel-head"><div><p className="eyebrow">YOUR CAMPUS FINDS</p><h2>{checkout?'Delivery details':'Your bag'}<span>.</span></h2></div><button className="close" onClick={()=>{setCartOpen(false);setCheckout(false)}}>×</button></div>{!checkout?<>{cart.length?<><div className="cart-items">{cart.map(item=><div className="cart-row" key={item.product.id}><div className="cart-emoji">{item.product.image}</div><div className="cart-info"><b>{item.product.name}</b><small>{money(item.product.price)} each</small><div className="qty-control"><button onClick={()=>updateQty(item.product.id,item.quantity-1)}>−</button><span>{item.quantity}</span><button onClick={()=>updateQty(item.product.id,item.quantity+1)}>+</button></div></div><div className="cart-price"><b>{money(item.product.price*item.quantity)}</b><button onClick={()=>updateQty(item.product.id,0)}>Remove</button></div></div>)}</div><div className="cart-bottom"><div className="subtotal"><span>Subtotal</span><b>{money(total)}</b></div><small>Delivery is on us. Mock checkout, no payment required.</small><button className="primary wide" onClick={()=>setCheckout(true)}>Continue to delivery <span>→</span></button></div></>:<div className="empty-cart"><span>🛍️</span><h3>Your bag is taking a study break.</h3><p className="muted">Find something useful for your next big idea.</p><button className="primary" onClick={()=>setCartOpen(false)}>Explore the store</button></div>}</>:<form className="checkout-form" onSubmit={placeOrder}><button type="button" className="back-link" onClick={()=>setCheckout(false)}>← Back to your bag</button><label>Contact number<input type="tel" value={phone} onChange={e=>setPhone(e.target.value)} minLength={7} required placeholder="Your phone number" /></label><div className="address-toggle"><button type="button" className={addressMode==='saved'?'selected':''} onClick={()=>setAddressMode('saved')}>Saved address</button><button type="button" className={addressMode==='new'?'selected':''} onClick={()=>setAddressMode('new')}>＋ New address</button></div>{addressMode==='saved'?(address?<div className="address-card">⌖ <span>{address}</span><button type="button" onClick={()=>setAddressMode('new')}>Change</button></div>:<div className="muted address-empty">No saved address yet. Add a new one to continue.</div>):<label>Delivery address<textarea value={newAddress} onChange={e=>setNewAddress(e.target.value)} rows={3} required placeholder="House / hostel, street, city, PIN code" /></label>}<div className="checkout-summary"><span>{cart.reduce((n,i)=>n+i.quantity,0)} items</span><b>{money(total)}</b></div><button className="primary wide">Confirm mock order <span>→</span></button><small className="safe-note">No payment is collected for this demo order.</small></form>}</aside></div>}
    {selected&&<div className="overlay modal-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setSelected(null)}}><section className="product-modal"><button className="close" onClick={()=>setSelected(null)}>×</button><div className="modal-image">{selected.image}<span>{selected.category}</span></div><div className="modal-content"><p className="eyebrow">A CAMPUS CART FAVORITE</p><h2>{selected.name}</h2><p className="muted">{selected.description}</p><b className="modal-price">{money(selected.price)}</b><p className="stock">{selected.stock>0?`${selected.stock} in stock`:'Out of stock'}</p><div className="modal-actions"><div className="qty-control"><button onClick={()=>setQuantity(Math.max(1,quantity-1))}>−</button><span>{quantity}</span><button onClick={()=>setQuantity(Math.min(selected.stock,quantity+1))}>+</button></div><button className="primary" disabled={selected.stock===0} onClick={()=>addToCart(selected,quantity)}>Add to bag <span>→</span></button></div></div></section></div>}
    {notice&&<div className="toast">{notice}<button onClick={()=>setNotice('')}>×</button></div>}
  </div>
}

function ProductCard({product,badge,onSelect,onAdd}:{product:Product;badge?:string;onSelect:()=>void;onAdd:()=>void}) {
  return <article className="product-card"><button className="product-image" onClick={onSelect} aria-label={`View ${product.name}`}><span className="product-emoji" role="img" aria-label={product.name}>{product.image}</span>{badge&&<span className="product-badge">{badge}</span>}<span className="quick-view">Quick view ↗</span></button><div className="product-meta"><div><small>{product.category.toUpperCase()}</small><h3>{product.name}</h3></div></div><p className="product-description">{product.description}</p><div className="product-card-footer"><div><div className="product-price">{money(product.price)}</div><small className={product.stock>0?'stock-count':'stock-count sold-out'}>{product.stock>0?`${product.stock} available`:'Out of stock'}</small></div><button className="card-add" onClick={onAdd} disabled={product.stock===0}>Add to cart <span>＋</span></button></div></article>
}
