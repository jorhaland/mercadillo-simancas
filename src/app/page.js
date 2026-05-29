'use client'
import { useEffect, useState, useMemo } from 'react'
import { supabase } from '../lib/supabaseClient'

export default function Home() {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  
  // Estados Login
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loadingLogin, setLoadingLogin] = useState(false)

  // Estados POS
  const [variants, setVariants] = useState([])
  const [cart, setCart] = useState([])
  const [customPrice, setCustomPrice] = useState('')
  const [activeProduct, setActiveProduct] = useState(null)
  const [selectedVariantId, setSelectedVariantId] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [successOrder, setSuccessOrder] = useState(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      if (session) loadProfile(session.user.id)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      if (session) loadProfile(session.user.id)
    })
    return () => subscription.unsubscribe()
  }, [])

  const loadProfile = async (userId) => {
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).single()
    if (data) setProfile(data)
    fetchVariants()
  }

  // --- LÓGICA DE LOGIN ---
  const handleLogin = async (e) => {
    e.preventDefault()
    setLoadingLogin(true)
    // Truco: Añadimos el dominio falso por debajo para usar el auth nativo
    const fakeEmail = `${username.toLowerCase().trim()}@simancas.com`
    const { error } = await supabase.auth.signInWithPassword({ email: fakeEmail, password })
    if (error) alert("Usuario o contraseña incorrectos")
    setLoadingLogin(false)
  }

  const handleLogout = async () => await supabase.auth.signOut()

  // --- LÓGICA POS (Reducida por espacio, pero igual a la anterior) ---
  const fetchVariants = async () => {
    const { data } = await supabase.from('variants').select('*, products(name, base_price)').order('id', { ascending: true })
    if (data) setVariants(data)
  }

  const groupedProducts = useMemo(() => {
    const groups = variants.reduce((acc, variant) => {
      const prodId = variant.product_id
      if (!acc[prodId]) {
        acc[prodId] = { id: prodId, name: variant.products?.name, base_price: variant.products?.base_price, total_stock: 0, variants: [] }
      }
      acc[prodId].variants.push(variant)
      acc[prodId].total_stock += variant.current_stock
      return acc
    }, {})
    return Object.values(groups)
  }, [variants])

  const openProductModal = (product) => { setActiveProduct(product); setQuantity(1); const first = product.variants.find(v => v.current_stock > 0); setSelectedVariantId(first ? first.id.toString() : ''); }
  const closeProductModal = () => { setActiveProduct(null); setSelectedVariantId(''); setQuantity(1); }

  const confirmAddToCart = () => {
    if (!selectedVariantId) return alert("Selecciona una talla")
    const variantToAdd = activeProduct.variants.find(v => v.id.toString() === selectedVariantId)
    if (quantity > variantToAdd.current_stock) return alert("No hay suficiente stock")
    
    setCart((currentCart) => {
      const existing = currentCart.find(item => item.variant_id === variantToAdd.id)
      if (existing) {
        if (existing.quantity + quantity > variantToAdd.current_stock) { alert("Límite de stock alcanzado"); return currentCart; }
        return currentCart.map(i => i.variant_id === variantToAdd.id ? { ...i, quantity: i.quantity + quantity } : i)
      }
      return [...currentCart, { variant_id: variantToAdd.id, name: activeProduct.name, size: variantToAdd.size_value, price: activeProduct.base_price, quantity }]
    }); closeProductModal();
  }
  
  const removeFromCart = (id) => setCart(current => current.filter(i => i.variant_id !== id))
  
  const subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0)
  const finalTotal = customPrice !== '' ? parseFloat(customPrice) : subtotal

  const handleCheckout = async (paymentMethod) => {
    if (cart.length === 0) return alert("El carrito está vacío")
    const cartPayload = cart.map(i => ({ variant_id: i.variant_id, quantity: i.quantity, price: i.price }))
    const { data: orderId, error } = await supabase.rpc('process_checkout', { p_payment_method: paymentMethod, p_total_paid: finalTotal, p_cart: cartPayload })
    if (error) return alert("Error al procesar la venta.")
    setSuccessOrder({ id: orderId.split('-')[0], method: paymentMethod, total: finalTotal })
    setCart([]); setCustomPrice(''); fetchVariants(); // Refrescar stock manual
  }

  // --- VISTA 1: PANTALLA DE LOGIN ---
  if (!session) {
    return (
      <main className="min-h-screen bg-gray-100 flex items-center justify-center p-4 font-sans">
        <div className="bg-white p-8 rounded-xl shadow-2xl w-full max-w-md border-t-8 border-blue-800">
          <h1 className="text-3xl font-black text-center text-blue-900 mb-2">MERCADILLO</h1>
          <p className="text-center text-gray-500 font-bold mb-8">CD Villa de Simancas</p>
          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="block text-sm font-black text-gray-900 mb-2">Usuario</label>
              <input type="text" placeholder="Ej: paco" value={username} onChange={(e) => setUsername(e.target.value)} className="w-full border-2 border-gray-300 p-3 rounded-lg text-black font-bold focus:border-blue-600 focus:outline-none uppercase" required />
            </div>
            <div>
              <label className="block text-sm font-black text-gray-900 mb-2">Contraseña</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full border-2 border-gray-300 p-3 rounded-lg text-black font-bold focus:border-blue-600 focus:outline-none" required />
            </div>
            <button type="submit" disabled={loadingLogin} className="w-full bg-blue-800 hover:bg-blue-900 text-white font-black py-4 rounded-lg text-lg shadow-lg transition-colors mt-4">
              {loadingLogin ? 'ENTRANDO...' : 'INICIAR SESIÓN'}
            </button>
          </form>
        </div>
      </main>
    )
  }

  // --- VISTA 2: POS PRINCIPAL ---
  return (
    <main className="min-h-screen bg-gray-100 p-4 font-sans flex flex-col md:flex-row gap-6 relative">
      <div className="flex-1">
        <header className="bg-blue-900 text-white p-4 rounded-xl shadow-lg mb-6 flex flex-col lg:flex-row justify-between items-center gap-4">
          <div>
            <h1 className="text-2xl font-black tracking-wide">POS SIMANCAS</h1>
            <p className="text-sm font-bold text-blue-300">Vendedor: {profile?.username?.toUpperCase()}</p>
          </div>
          <div className="flex flex-wrap gap-3 justify-center">
            <a href="/estadisticas" className="bg-purple-600 hover:bg-purple-700 px-4 py-2 rounded-lg text-sm font-black shadow-md border border-purple-500 transition-colors">
              📊 ESTADÍSTICAS
            </a>
            <a href="/devoluciones" className="bg-orange-600 hover:bg-orange-700 px-4 py-2 rounded-lg text-sm font-black shadow-md border border-orange-500 transition-colors">
              ↩️ DEVOLUCIONES
            </a>
            {profile?.role === 'admin' && (
              <a href="/admin" className="bg-gray-800 hover:bg-gray-700 px-4 py-2 rounded-lg text-sm font-black shadow-md border border-gray-600 transition-colors">
                ⚙️ ADMIN
              </a>
            )}
            <button onClick={handleLogout} className="bg-red-600 hover:bg-red-700 px-4 py-2 rounded-lg text-sm font-black shadow-md border border-red-500 transition-colors">SALIR</button>
          </div>
        </header>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {groupedProducts.length === 0 ? <p className="text-gray-500 font-bold p-4 bg-white rounded-lg">El inventario está vacío.</p> : 
            groupedProducts.map((product) => (
              <div key={product.id} className="bg-white p-5 rounded-xl shadow-md border-2 border-gray-200 flex flex-col justify-between cursor-pointer hover:border-blue-500 hover:shadow-lg transition-all" onClick={() => product.total_stock > 0 && openProductModal(product)}>
                <div>
                  <h3 className="font-black text-gray-900 text-lg leading-tight">{product.name}</h3>
                  <p className="text-blue-700 font-black text-xl mt-2">{product.base_price} €</p>
                </div>
                <div className="mt-4 flex justify-between items-center border-t-2 border-gray-100 pt-3">
                  <span className={`px-3 py-1 rounded-md text-sm font-black ${product.total_stock > 0 ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                    Stock: {product.total_stock}
                  </span>
                </div>
              </div>
          ))}
        </div>
      </div>

      {/* CARRITO */}
      <div className="w-full md:w-[400px] bg-white p-6 rounded-xl shadow-2xl border-2 border-gray-200 h-fit sticky top-4">
        <h2 className="text-2xl font-black border-b-2 border-gray-200 pb-2 mb-4 text-gray-900">Cesta Actual</h2>
        {cart.length === 0 ? <p className="text-gray-500 font-bold text-center py-8">No hay artículos</p> : (
          <div className="space-y-4 mb-6 max-h-[40vh] overflow-y-auto pr-2">
            {cart.map((item) => (
              <div key={item.variant_id} className="flex justify-between items-center border-b-2 border-gray-100 pb-3">
                <div>
                  <p className="font-black text-gray-900">{item.name}</p>
                  <p className="text-sm text-gray-600 font-bold mt-1">Talla: <span className="text-blue-700">{item.size}</span> | Cant: <span className="text-blue-700">{item.quantity}</span></p>
                </div>
                <div className="flex items-center gap-3">
                  <p className="font-black text-gray-900 text-lg">{item.price * item.quantity}€</p>
                  <button onClick={() => removeFromCart(item.variant_id)} className="text-white bg-red-500 hover:bg-red-600 p-2 rounded-lg font-black w-8 h-8 flex items-center justify-center">X</button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="bg-gray-100 p-5 rounded-xl mb-6 border-2 border-gray-300">
          <div className="flex justify-between items-center mb-3 text-lg font-black text-gray-700"><span>Subtotal:</span><span>{subtotal} €</span></div>
          <div>
            <label className="block text-xs font-black text-gray-600 mb-2">PRECIO NEGOCIADO / PACK</label>
            <input type="number" placeholder="Ej: 25.00" value={customPrice} onChange={(e) => setCustomPrice(e.target.value)} className="w-full border-2 border-gray-400 p-3 rounded-lg text-xl font-black text-blue-900 bg-white focus:outline-none focus:border-blue-600" />
          </div>
          <div className="flex justify-between items-center mt-4 pt-4 border-t-2 border-gray-300">
            <span className="text-xl font-black text-gray-900">TOTAL:</span>
            <span className="text-4xl font-black text-green-600">{finalTotal} €</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <button onClick={() => handleCheckout('Efectivo')} className="bg-green-600 hover:bg-green-700 text-white font-black py-4 rounded-xl text-sm shadow-md transition-transform active:scale-95">EFECTIVO</button>
          <button onClick={() => handleCheckout('Bizum')} className="bg-blue-500 hover:bg-blue-600 text-white font-black py-4 rounded-xl text-sm shadow-md transition-transform active:scale-95">BIZUM</button>
          <button onClick={() => handleCheckout('Tarjeta')} className="bg-gray-900 hover:bg-black text-white font-black py-4 rounded-xl text-sm shadow-md transition-transform active:scale-95">TARJETA</button>
        </div>
      </div>

      {/* MODALES IGUALES... */}
      {activeProduct && (
        <div className="fixed inset-0 bg-gray-900 bg-opacity-80 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-md border-4 border-blue-900">
            <h2 className="text-2xl font-black text-gray-900 mb-1 leading-tight">{activeProduct.name}</h2>
            <p className="text-blue-700 font-black text-xl mb-6">{activeProduct.base_price} €</p>
            
            <div className="mb-6">
              <label className="block text-sm font-black text-gray-700 mb-3">SELECCIONA TALLA:</label>
              <div className="grid grid-cols-3 gap-3">
                {activeProduct.variants.map(variant => (
                  <button key={variant.id} disabled={variant.current_stock === 0} onClick={() => setSelectedVariantId(variant.id.toString())}
                    className={`py-3 rounded-xl border-2 text-sm font-black transition-all ${variant.current_stock === 0 ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed' : selectedVariantId === variant.id.toString() ? 'bg-blue-700 text-white border-blue-800 shadow-inner' : 'bg-white text-gray-800 border-gray-300 hover:border-blue-500'}`}>
                    {variant.size_value}
                    <span className="block text-[10px] font-bold opacity-80 mt-1">{variant.current_stock === 0 ? 'AGOTADO' : `Stock: ${variant.current_stock}`}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="mb-8">
              <label className="block text-sm font-black text-gray-700 mb-3">CANTIDAD:</label>
              <div className="flex items-center gap-4 bg-gray-100 p-3 rounded-xl border-2 border-gray-200 w-fit">
                <button onClick={() => setQuantity(q => Math.max(1, q - 1))} className="bg-white text-gray-900 w-12 h-12 rounded-lg font-black text-2xl shadow">-</button>
                <span className="text-3xl font-black text-blue-800 w-12 text-center">{quantity}</span>
                <button onClick={() => setQuantity(q => Math.min(activeProduct.variants.find(v => v.id.toString() === selectedVariantId)?.current_stock || 0, q + 1))} className="bg-white text-gray-900 w-12 h-12 rounded-lg font-black text-2xl shadow">+</button>
              </div>
            </div>

            <div className="flex gap-4">
              <button onClick={closeProductModal} className="flex-1 bg-gray-300 hover:bg-gray-400 text-gray-900 font-black py-4 rounded-xl">CANCELAR</button>
              <button onClick={confirmAddToCart} disabled={!selectedVariantId} className="flex-1 bg-blue-700 hover:bg-blue-800 text-white font-black py-4 rounded-xl shadow-lg disabled:opacity-50">AL CARRITO</button>
            </div>
          </div>
        </div>
      )}

      {successOrder && (
        <div className="fixed inset-0 bg-gray-900 bg-opacity-90 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl shadow-2xl p-8 w-full max-w-sm text-center border-8 border-green-500">
            <div className="text-green-500 text-7xl mb-4">✅</div>
            <h2 className="text-4xl font-black text-gray-900 mb-2">¡COBRADO!</h2>
            <p className="text-gray-700 font-black text-xl mb-6">Total: {successOrder.total}€ ({successOrder.method})</p>
            <div className="bg-blue-50 border-4 border-blue-200 p-6 rounded-2xl mb-8">
              <p className="text-sm font-black text-blue-800 mb-2">ID DEL TICKET</p>
              <p className="text-5xl font-black text-blue-900 tracking-widest uppercase">{successOrder.id}</p>
            </div>
            <button onClick={() => setSuccessOrder(null)} className="w-full bg-green-600 hover:bg-green-700 text-white font-black py-5 rounded-2xl text-2xl shadow-xl">NUEVA VENTA</button>
          </div>
        </div>
      )}
    </main>
  )
}