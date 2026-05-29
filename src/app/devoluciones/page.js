'use client'
import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabaseClient'

export default function DevolucionesPage() {
  const [orders, setOrders] = useState([])
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [searchId, setSearchId] = useState('')

  useEffect(() => {
    fetchRecentOrders()
  }, [])

  const fetchRecentOrders = async () => {
    const { data, error } = await supabase
      .from('orders')
      .select(`
        *, 
        order_items(
          *, 
          variants(size_value, size_category, products(name))
        )
      `)
      .order('created_at', { ascending: false })
      .limit(50) // Traemos más para poder buscar

    if (!error) setOrders(data)
  }

  // ALGORITMO DE DEVOLUCIÓN DE PACKS
  const calculateReturnData = (order) => {
    const sumIndividual = order.order_items.reduce((sum, item) => sum + (item.applied_price * item.quantity), 0)
    const D = sumIndividual > 0 ? (sumIndividual - order.total_paid) / sumIndividual : 0
    return { sumIndividual, D }
  }

  const handleReturnItem = async (order, item) => {
    const { D } = calculateReturnData(order)
    const refundAmount = item.applied_price * (1 - D)

    const isConfirmed = window.confirm(
      `¿Devolver 1 unidad de ${item.variants.products.name}? \n\n` +
      `Se reembolsarán: ${refundAmount.toFixed(2)}€ al cliente.\n` +
      `(El stock se sumará automáticamente al inventario).`
    )

    if (!isConfirmed) return

    const { error } = await supabase.rpc('process_return', {
      p_order_id: order.id,
      p_variant_id: item.variant_id,
      p_refund_amount: refundAmount
    })

    if (error) {
      alert("Error procesando devolución: " + error.message)
    } else {
      alert(`✅ Devolución completada. Entrega ${refundAmount.toFixed(2)}€ al cliente.`)
      fetchRecentOrders()
      setSelectedOrder(null)
    }
  }

  // Filtrado por buscador
  const displayedOrders = searchId.trim() === '' 
    ? orders 
    : orders.filter(o => o.id.toLowerCase().startsWith(searchId.toLowerCase().trim()))

  return (
    <main className="min-h-screen bg-gray-100 p-4 font-sans">
      <header className="bg-orange-600 text-white p-4 rounded-lg shadow-md mb-6 flex justify-between items-center">
        <h1 className="text-2xl font-bold">Gestión de Devoluciones</h1>
        <a href="/" className="bg-orange-800 hover:bg-orange-900 px-4 py-2 rounded text-sm font-bold transition-colors shadow">
          ← Volver a Ventas
        </a>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-6xl mx-auto">
        
        {/* LISTA Y BUSCADOR */}
        <div className="bg-white p-6 rounded-lg shadow border-2 border-gray-200 flex flex-col h-[80vh]">
          <h2 className="text-xl font-black text-gray-900 mb-4">Buscar Ticket</h2>
          
          <input 
            type="text" 
            placeholder="Introduce el ID del Ticket (Ej: 123e4567)" 
            value={searchId}
            onChange={(e) => setSearchId(e.target.value)}
            className="w-full border-4 border-orange-200 p-4 rounded-lg text-gray-900 bg-white font-black text-xl mb-6 focus:outline-none focus:border-orange-500 uppercase"
          />

          <div className="flex-1 overflow-y-auto pr-2 space-y-3">
            {displayedOrders.length === 0 ? (
              <p className="text-gray-500 font-bold text-center mt-4">No se encontraron tickets con ese ID.</p>
            ) : (
              displayedOrders.map(order => {
                const shortId = order.id.split('-')[0]
                const totalItems = order.order_items.reduce((sum, item) => sum + item.quantity, 0)
                
                return (
                  <div 
                    key={order.id} 
                    onClick={() => setSelectedOrder(order)}
                    className={`p-4 rounded-lg border-2 cursor-pointer transition-colors ${selectedOrder?.id === order.id ? 'border-orange-500 bg-orange-50 shadow-md' : 'border-gray-200 hover:border-orange-300'}`}
                  >
                    <div className="flex justify-between items-center mb-1">
                      <span className="font-black text-gray-900 text-lg">Ticket: {shortId.toUpperCase()}</span>
                      <span className="font-black text-green-700 text-xl">{Number(order.total_paid).toFixed(2)}€</span>
                    </div>
                    <div className="flex justify-between text-sm text-gray-600 font-bold">
                      <span>{new Date(order.created_at).toLocaleTimeString()}</span>
                      <span>{totalItems} artículos | {order.payment_method}</span>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>

        {/* DETALLE Y CÁLCULO DE REEMBOLSO */}
        <div className="bg-white p-6 rounded-lg shadow border-2 border-gray-200 h-fit">
          <h2 className="text-xl font-black text-gray-900 mb-4 border-b pb-2">Detalle para Devolución</h2>
          
          {!selectedOrder ? (
            <div className="p-8 text-center border-2 border-dashed border-gray-300 rounded-lg bg-gray-50">
              <p className="text-gray-500 font-bold text-lg">Selecciona un pedido de la izquierda para procesar una devolución.</p>
            </div>
          ) : (
            <div>
              <div className="bg-gray-100 p-4 rounded-lg mb-6 border-2 border-gray-300">
                <p className="flex justify-between mb-1 font-bold text-gray-700">
                  <span>Importe pagado por el cliente:</span>
                  <span className="text-black font-black text-lg">{Number(selectedOrder.total_paid).toFixed(2)}€</span>
                </p>
                <p className="flex justify-between text-sm font-bold text-gray-500">
                  <span>Valor real de los artículos:</span>
                  <span>{calculateReturnData(selectedOrder).sumIndividual.toFixed(2)}€</span>
                </p>
                {calculateReturnData(selectedOrder).D > 0 && (
                  <div className="mt-4 border-2 border-orange-400 bg-orange-50 p-3 rounded text-sm">
                    <p className="font-black text-orange-700 mb-1">⚠️ PACK DETECTADO</p>
                    <p className="font-bold text-orange-900">
                      Este pedido tiene un {(calculateReturnData(selectedOrder).D * 100).toFixed(1)}% de descuento aplicado. Los reembolsos se han ajustado proporcionalmente para evitar descuadres.
                    </p>
                  </div>
                )}
              </div>

              <h3 className="font-bold text-gray-800 mb-3">Artículos del ticket:</h3>
              <div className="space-y-3">
                {selectedOrder.order_items.map(item => {
                  const { D } = calculateReturnData(selectedOrder)
                  const refundAmount = item.applied_price * (1 - D)

                  return (
                    <div key={item.id} className="flex justify-between items-center p-4 border-2 border-gray-200 rounded-lg bg-gray-50">
                      <div>
                        <p className="font-black text-gray-900 text-lg">{item.variants.products.name}</p>
                        <p className="text-sm font-bold text-gray-600 mt-1">Talla: {item.variants.size_value} | Cantidad actual: <span className="text-blue-700 font-black">{item.quantity}</span></p>
                      </div>
                      <button 
                        onClick={() => handleReturnItem(selectedOrder, item)}
                        className="bg-orange-500 hover:bg-orange-600 text-white font-black px-4 py-2 rounded shadow transition-colors flex flex-col items-center"
                      >
                        <span>DEVOLVER 1ud.</span>
                        <span className="text-sm">({refundAmount.toFixed(2)}€)</span>
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>

      </div>
    </main>
  )
}