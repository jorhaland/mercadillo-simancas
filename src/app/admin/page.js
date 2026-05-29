'use client'
import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabaseClient'

export default function AdminPage() {
  const [profile, setProfile] = useState(null)
  const [activeTab, setActiveTab] = useState('manage')

  const [productsList, setProductsList] = useState([])
  const [usersList, setUsersList] = useState([])

  const [editingProductId, setEditingProductId] = useState(null)
  const [productName, setProductName] = useState('')
  const [basePrice, setBasePrice] = useState('')
  const [variantsInput, setVariantsInput] = useState([{ size_category: 'Adulto', size_value: 'M', current_stock: 0 }])
  
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)

  const [newUsername, setNewUsername] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newRole, setNewRole] = useState('seller')
  const [isCreatingUser, setIsCreatingUser] = useState(false)
  
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) checkAdminAccess(session.user.id)
    })
  }, [])

  const checkAdminAccess = async (userId) => {
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).single()
    if (data?.role !== 'admin') window.location.href = '/'
    setProfile(data)
    fetchAllData()
    fetchUsers()
  }

  const fetchAllData = async () => {
    const { data } = await supabase.from('products').select('*, variants(*)').order('id', { ascending: false })
    if (data) setProductsList(data)
  }

  const fetchUsers = async () => {
    const { data } = await supabase.from('profiles').select('*').order('role')
    if (data) setUsersList(data)
  }

  const handleLogin = async (e) => {
    e.preventDefault()
    setLoading(true)
    const fakeEmail = `${username.toLowerCase().trim()}@simancas.com`
    const { error } = await supabase.auth.signInWithPassword({ email: fakeEmail, password })
    if (error) alert("Usuario o contraseña incorrectos")
    setLoading(false)
  }

  const handleLogout = async () => await supabase.auth.signOut()

  // --- NUEVA LÓGICA DE CREACIÓN DE USUARIOS (CONECTADA A LA API) ---
  const handleCreateUser = async (e) => {
    e.preventDefault()
    setIsCreatingUser(true)

    try {
      // Llamamos a la ruta de backend segura que hemos creado
      const response = await fetch('/api/create-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: newUsername,
          password: newPassword,
          role: newRole
        })
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Error desconocido al crear usuario')
      }

      alert(`✅ Usuario ${newUsername} creado con éxito.`)
      setNewUsername('')
      setNewPassword('')
      fetchUsers()

    } catch (error) {
      alert("Error: " + error.message)
    } finally {
      setIsCreatingUser(false)
    }
  }

  const handleDeleteUser = async (id, name) => {
    // Si necesitas borrar usuarios en el futuro de forma segura, 
    // también deberás crear otra ruta API para ello. 
    // Por ahora, lo mantenemos como alerta para evitar borrados accidentales desde el cliente.
    alert(`Para borrar a ${name} de forma segura, elimínalo desde el panel de Supabase.`)
  }

  const addVariantRow = () => setVariantsInput([...variantsInput, { size_category: 'Adulto', size_value: 'M', current_stock: 0 }])
  const updateVariantRow = (i, f, v) => { const n = [...variantsInput]; n[i][f] = v; if (f === 'size_category') n[i].size_value = v === 'Adulto' ? 'M' : '10'; setVariantsInput(n) }
  const removeVariantRow = (i) => setVariantsInput(variantsInput.filter((_, idx) => idx !== i))
  const resetForm = () => { setEditingProductId(null); setProductName(''); setBasePrice(''); setVariantsInput([{ size_category: 'Adulto', size_value: 'M', current_stock: 0 }]); }

  const handleSaveProduct = async (e) => {
    e.preventDefault()
    if (editingProductId) {
      await supabase.from('products').update({ name: productName, base_price: parseFloat(basePrice) }).eq('id', editingProductId)
      await supabase.from('variants').delete().eq('product_id', editingProductId)
      await supabase.from('variants').insert(variantsInput.map(v => ({ product_id: editingProductId, size_category: v.size_category, size_value: v.size_value, current_stock: parseInt(v.current_stock)||0 })))
    } else {
      const { data } = await supabase.from('products').insert([{ name: productName, base_price: parseFloat(basePrice) }]).select()
      await supabase.from('variants').insert(variantsInput.map(v => ({ product_id: data[0].id, size_category: v.size_category, size_value: v.size_value, current_stock: parseInt(v.current_stock)||0 })))
    }
    alert("✅ Catálogo actualizado"); resetForm(); fetchAllData(); setActiveTab('manage')
  }

  const handleDeleteProduct = async (id) => {
    if (!confirm("¿Borrar producto?")) return
    await supabase.from('products').delete().eq('id', id)
    fetchAllData()
  }

  const handleDownloadCSV = async () => {
    const { data } = await supabase.from('order_items').select(`quantity, applied_price, orders(id, created_at, payment_method, total_paid), variants(size_value, products(name))`).order('id', { ascending: false })
    if (!data || data.length === 0) return alert("No hay ventas")
    const rows = data.map(r => [ r.orders.id.split('-')[0].toUpperCase(), `"${new Date(r.orders.created_at).toLocaleString('es-ES')}"`, r.orders.payment_method, `"${r.variants?.products?.name || 'Eliminado'}"`, r.variants?.size_value || 'N/A', r.quantity, r.applied_price, r.orders.total_paid ].join(','))
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob(["\uFEFF" + ['ID,Fecha,Método,Producto,Talla,Cant,Precio,Total'].join(','), ...rows].join('\n'), { type: 'text/csv;charset=utf-8;' }))
    link.download = `Ventas_Mercadillo.csv`; link.click()
  }

  if (!profile) {
    return (
      <main className="min-h-screen bg-gray-200 flex items-center justify-center p-4 font-sans">
        <div className="bg-white p-8 rounded-xl shadow-2xl w-full max-w-md border-4 border-black">
          <h1 className="text-3xl font-black text-center text-black mb-6">ACCESO ADMIN</h1>
          <form onSubmit={handleLogin} className="space-y-6">
            <div>
              <label className="block text-sm font-black text-black mb-2">Usuario (Login)</label>
              <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} className="w-full border-4 border-gray-500 p-3 rounded text-black bg-white font-black focus:border-black focus:outline-none uppercase" required />
            </div>
            <div>
              <label className="block text-sm font-black text-black mb-2">Contraseña</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full border-4 border-gray-500 p-3 rounded text-black bg-white font-black focus:border-black focus:outline-none" required />
            </div>
            <button type="submit" disabled={loading} className="w-full bg-black hover:bg-gray-800 text-white font-black py-4 rounded-lg mt-2 border-2 border-black">
              {loading ? 'VERIFICANDO...' : 'ENTRAR'}
            </button>
          </form>
          <div className="mt-8 text-center border-t-4 border-black pt-6">
             <a href="/" className="text-sm text-black font-black hover:underline">← VOLVER AL TERMINAL POS</a>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-gray-200 p-4 font-sans pb-20">
      <header className="bg-black text-white p-4 rounded-xl shadow-md mb-6 flex justify-between items-center border-4 border-black">
        <h1 className="text-xl font-black uppercase">⚙️ PANEL DE ADMINISTRACIÓN</h1>
        <div className="flex gap-4">
          <a href="/" className="bg-blue-700 hover:bg-blue-800 px-6 py-3 rounded-lg text-sm font-black shadow-md border-2 border-blue-900 text-white">IR AL POS</a>
          <button onClick={handleLogout} className="bg-red-700 hover:bg-red-800 px-6 py-3 rounded-lg text-sm font-black shadow-md border-2 border-red-900 text-white">SALIR</button>
        </div>
      </header>

      <div className="max-w-6xl mx-auto flex gap-2 mb-6 border-b-4 border-gray-500 pb-2 overflow-x-auto">
        <button onClick={() => {setActiveTab('manage'); resetForm()}} className={`px-6 py-4 font-black rounded-t-xl transition-colors border-4 border-b-0 border-gray-500 ${activeTab === 'manage' ? 'bg-black text-white' : 'bg-white text-black hover:bg-gray-200'}`}>📦 Catálogo</button>
        <button onClick={() => setActiveTab('form')} className={`px-6 py-4 font-black rounded-t-xl transition-colors border-4 border-b-0 border-gray-500 ${activeTab === 'form' ? 'bg-black text-white' : 'bg-white text-black hover:bg-gray-200'}`}>{editingProductId ? '✏️ Editar Producto' : '➕ Añadir Producto'}</button>
        <button onClick={() => setActiveTab('users')} className={`px-6 py-4 font-black rounded-t-xl transition-colors border-4 border-b-0 border-gray-500 ${activeTab === 'users' ? 'bg-black text-white' : 'bg-white text-black hover:bg-gray-200'}`}>👥 Usuarios</button>
        <button onClick={() => setActiveTab('export')} className={`px-6 py-4 font-black rounded-t-xl transition-colors border-4 border-b-0 border-gray-500 ${activeTab === 'export' ? 'bg-black text-white' : 'bg-white text-black hover:bg-gray-200'}`}>📊 Exportar Excel</button>
      </div>

      <div className="max-w-6xl mx-auto">
        {/* PESTAÑA: USUARIOS */}
        {activeTab === 'users' && (
          <div className="bg-white p-6 rounded-xl shadow-lg border-4 border-black">
            <h2 className="text-3xl font-black text-black mb-6 border-b-4 border-black pb-2 uppercase">Gestión de Vendedores</h2>
            
            <form onSubmit={handleCreateUser} className="bg-gray-200 p-6 rounded-xl border-4 border-gray-500 mb-8 flex flex-col md:flex-row gap-4 items-end">
              <div className="flex-1">
                <label className="block text-sm font-black text-black mb-2">Nombre de Usuario (Login)</label>
                <input type="text" value={newUsername} onChange={(e)=>setNewUsername(e.target.value)} placeholder="Ej: andres_bar" className="w-full border-4 border-gray-500 p-3 rounded font-black text-black lowercase bg-white" required />
              </div>
              <div className="flex-1">
                <label className="block text-sm font-black text-black mb-2">Contraseña</label>
                <input type="text" value={newPassword} onChange={(e)=>setNewPassword(e.target.value)} placeholder="Mínimo 6 caracteres" className="w-full border-4 border-gray-500 p-3 rounded font-black text-black bg-white" required minLength="6" />
              </div>
              <div className="w-48">
                <label className="block text-sm font-black text-black mb-2">Rol</label>
                <select value={newRole} onChange={(e)=>setNewRole(e.target.value)} className="w-full border-4 border-gray-500 p-3 rounded font-black text-black bg-white">
                  <option value="seller">Vendedor</option>
                  <option value="admin">Administrador</option>
                </select>
              </div>
              <button type="submit" disabled={isCreatingUser} className="bg-black hover:bg-gray-800 text-white font-black px-8 py-3 rounded shadow-md h-[56px] border-2 border-black disabled:bg-gray-600">
                {isCreatingUser ? 'CREANDO...' : 'CREAR USUARIO'}
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {usersList.map(u => (
                <div key={u.id} className="border-4 border-gray-500 p-4 rounded-xl flex justify-between items-center bg-white shadow-sm">
                  <div>
                    <p className="font-black text-2xl text-black">{u.username.toUpperCase()}</p>
                    <p className="font-black text-sm text-gray-800 bg-gray-200 px-2 py-1 rounded inline-block mt-2 border-2 border-gray-400">ROL: {u.role.toUpperCase()}</p>
                  </div>
                  {u.id !== profile.id && (
                    <button onClick={()=>handleDeleteUser(u.id, u.username)} className="bg-red-600 text-white hover:bg-red-700 font-black px-6 py-3 rounded-lg border-4 border-red-900">BORRAR</button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* PESTAÑA: CATÁLOGO */}
        {activeTab === 'manage' && (
          <div className="bg-white p-6 rounded-xl shadow-lg border-4 border-black">
            <h2 className="text-3xl font-black text-black mb-6 border-b-4 border-black pb-2 uppercase">Catálogo</h2>
            <div className="space-y-4">
              {productsList.length === 0 && <p className="text-black font-black text-xl bg-gray-100 p-4 rounded border-4 border-gray-400">No hay productos. Ve a la pestaña de añadir.</p>}
              {productsList.map(prod => (
                <div key={prod.id} className="border-4 border-gray-500 rounded-xl p-6 flex flex-col md:flex-row justify-between items-center bg-gray-100">
                  <div className="w-full md:w-auto mb-4 md:mb-0">
                    <h3 className="font-black text-3xl text-black">{prod.name}</h3>
                    <p className="text-2xl text-green-800 font-black mt-1">{prod.base_price}€</p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {prod.variants.map(v => <span key={v.id} className="text-sm px-3 py-2 border-4 border-gray-500 rounded font-black text-black bg-white">{v.size_value}: {v.current_stock} uds.</span>)}
                    </div>
                  </div>
                  <div className="flex gap-3 w-full md:w-auto">
                    <button onClick={() => {setEditingProductId(prod.id); setProductName(prod.name); setBasePrice(prod.base_price); setVariantsInput(prod.variants); setActiveTab('form')}} className="flex-1 md:flex-none bg-yellow-400 hover:bg-yellow-500 text-black font-black px-8 py-4 rounded shadow border-4 border-yellow-600 text-lg">EDITAR</button>
                    <button onClick={() => handleDeleteProduct(prod.id)} className="flex-1 md:flex-none bg-red-600 hover:bg-red-700 text-white font-black px-8 py-4 rounded shadow border-4 border-red-900 text-lg">BORRAR</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* PESTAÑA: FORMULARIO */}
        {activeTab === 'form' && (
          <div className="bg-white p-6 rounded-xl shadow-lg border-4 border-black">
            <h2 className="text-3xl font-black text-black mb-6 border-b-4 border-black pb-2 uppercase">{editingProductId ? 'Editar Producto' : 'Formulario de Producto'}</h2>
            <form onSubmit={handleSaveProduct}>
              <div className="flex flex-col md:flex-row gap-4 mb-6">
                <div className="flex-1">
                  <label className="block text-sm font-black text-black mb-2 uppercase">Nombre del Artículo</label>
                  <input type="text" placeholder="Ej: Camiseta" value={productName} onChange={e=>setProductName(e.target.value)} className="w-full border-4 border-gray-500 p-4 rounded font-black text-black text-xl bg-white focus:outline-none focus:border-black" required />
                </div>
                <div className="w-full md:w-1/3">
                  <label className="block text-sm font-black text-black mb-2 uppercase">Precio Base (€)</label>
                  <input type="number" step="0.01" placeholder="Ej: 20.00" value={basePrice} onChange={e=>setBasePrice(e.target.value)} className="w-full border-4 border-gray-500 p-4 rounded font-black text-black text-xl bg-white focus:outline-none focus:border-black" required />
                </div>
              </div>
              
              <div className="bg-gray-200 p-6 rounded-xl border-4 border-gray-500 mb-8">
                <div className="flex justify-between items-center mb-6">
                  <h3 className="font-black text-black text-xl uppercase">Variantes y Stock</h3>
                  <button type="button" onClick={addVariantRow} className="bg-black hover:bg-gray-800 text-white font-black py-3 px-6 rounded border-4 border-black">+ AÑADIR TALLA</button>
                </div>
                
                {variantsInput.map((v, i) => (
                  <div key={i} className="flex flex-wrap gap-3 mb-4 items-end bg-white p-4 rounded border-4 border-gray-400">
                    <div className="flex-1 min-w-[120px]">
                      <label className="block text-xs font-black text-black mb-2 uppercase">Categoría</label>
                      <select value={v.size_category} onChange={e=>updateVariantRow(i, 'size_category', e.target.value)} className="w-full border-4 border-gray-500 p-3 rounded font-black text-black bg-white">
                        <option value="Adulto">Adulto</option>
                        <option value="Niño">Niño</option>
                      </select>
                    </div>
                    <div className="flex-1 min-w-[120px]">
                      <label className="block text-xs font-black text-black mb-2 uppercase">Talla</label>
                      <select value={v.size_value} onChange={e=>updateVariantRow(i, 'size_value', e.target.value)} className="w-full border-4 border-gray-500 p-3 rounded font-black text-black bg-white">
                        {(v.size_category==='Adulto'?['S','M','L','XL','OTRA']:['6','8','10','12','14','16']).map(t=><option key={t} value={t}>{t}</option>)}
                      </select>
                    </div>
                    <div className="flex-1 min-w-[120px]">
                      <label className="block text-xs font-black text-black mb-2 uppercase">Stock Inicial</label>
                      <input type="number" min="0" value={v.current_stock} onChange={e=>updateVariantRow(i, 'current_stock', e.target.value)} className="w-full border-4 border-gray-500 p-3 rounded font-black text-black bg-white text-xl" required/>
                    </div>
                    <button type="button" onClick={()=>removeVariantRow(i)} disabled={variantsInput.length===1} className="bg-red-600 hover:bg-red-700 text-white px-6 rounded font-black border-4 border-red-900 h-[60px] text-xl disabled:opacity-50">X</button>
                  </div>
                ))}
              </div>
              <button type="submit" className="w-full bg-green-700 hover:bg-green-800 text-white font-black py-6 rounded-xl text-3xl shadow-lg border-4 border-green-900 uppercase">{editingProductId ? 'ACTUALIZAR PRODUCTO' : 'CREAR PRODUCTO'}</button>
            </form>
          </div>
        )}

        {/* PESTAÑA: EXPORTAR */}
        {activeTab === 'export' && (
          <div className="bg-white p-10 rounded-xl shadow-lg text-center border-4 border-black">
            <h2 className="text-3xl font-black text-black mb-8 uppercase">Descargar Base de Datos CSV</h2>
            <button onClick={handleDownloadCSV} className="bg-green-700 hover:bg-green-800 text-white font-black text-2xl px-10 py-6 rounded-xl shadow-xl border-4 border-green-900 uppercase">📥 DESCARGAR DATOS DE VENTAS</button>
          </div>
        )}
      </div>
    </main>
  )
}