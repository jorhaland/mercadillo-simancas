'use client'
import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabaseClient'

export default function EstadisticasPage() {
  const [stats, setStats] = useState({
    totalIngresado: 0,
    pedidosTotales: 0,
    articulosVendidos: 0,
    efectivo: 0,
    bizum: 0,
    tarjeta: 0,
    topProductos: []
  })

  useEffect(() => {
    fetchStats()
    // Suscripción para que el Dashboard se actualice solo cuando alguien vende
    const channel = supabase.channel('stats-changes')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orders' }, fetchStats)
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [])

  const fetchStats = async () => {
    // Traer todos los pedidos
    const { data: ordersData } = await supabase.from('orders').select('*')
    // Traer detalle de líneas
    const { data: itemsData } = await supabase.from('order_items').select('quantity, variants(products(name))')

    if (ordersData && itemsData) {
      const totales = ordersData.reduce((acc, curr) => ({
        ingresado: acc.ingresado + parseFloat(curr.total_paid),
        efectivo: acc.efectivo + (curr.payment_method === 'Efectivo' ? parseFloat(curr.total_paid) : 0),
        bizum: acc.bizum + (curr.payment_method === 'Bizum' ? parseFloat(curr.total_paid) : 0),
        tarjeta: acc.tarjeta + (curr.payment_method === 'Tarjeta' ? parseFloat(curr.total_paid) : 0)
      }), { ingresado: 0, efectivo: 0, bizum: 0, tarjeta: 0 })

      // Calcular Top Ventas
      const conteoProductos = {}
      let totalArticulos = 0
      itemsData.forEach(item => {
        const prodName = item.variants?.products?.name || 'Desconocido'
        conteoProductos[prodName] = (conteoProductos[prodName] || 0) + item.quantity
        totalArticulos += item.quantity
      })

      const top = Object.entries(conteoProductos)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5) // Top 5

      setStats({
        totalIngresado: totales.ingresado,
        pedidosTotales: ordersData.length,
        articulosVendidos: totalArticulos,
        efectivo: totales.efectivo,
        bizum: totales.bizum,
        tarjeta: totales.tarjeta,
        topProductos: top
      })
    }
  }

  return (
    <main className="min-h-screen bg-gray-100 p-4 font-sans">
      <header className="bg-purple-900 text-white p-4 rounded-xl shadow-md mb-6 flex justify-between items-center max-w-5xl mx-auto">
        <h1 className="text-2xl font-black">📊 ESTADÍSTICAS EN VIVO</h1>
        <a href="/" className="bg-purple-700 hover:bg-purple-600 px-6 py-3 rounded-lg text-sm font-black shadow-md border-2 border-purple-500">
          VOLVER AL POS
        </a>
      </header>

      <div className="max-w-5xl mx-auto space-y-6">
        
        {/* FILA 1: KPIs Principales */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white p-6 rounded-2xl shadow-lg border-b-8 border-green-500 text-center">
            <h3 className="text-gray-500 font-black text-lg mb-2">CAJA TOTAL</h3>
            <p className="text-5xl font-black text-green-600">{stats.totalIngresado.toFixed(2)} €</p>
          </div>
          <div className="bg-white p-6 rounded-2xl shadow-lg border-b-8 border-blue-500 text-center">
            <h3 className="text-gray-500 font-black text-lg mb-2">TICKETS EMITIDOS</h3>
            <p className="text-5xl font-black text-blue-600">{stats.pedidosTotales}</p>
          </div>
          <div className="bg-white p-6 rounded-2xl shadow-lg border-b-8 border-purple-500 text-center">
            <h3 className="text-gray-500 font-black text-lg mb-2">ARTÍCULOS VENDIDOS</h3>
            <p className="text-5xl font-black text-purple-600">{stats.articulosVendidos}</p>
          </div>
        </div>

        {/* FILA 2: Desglose de Pago y Top Ventas */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          <div className="bg-white p-8 rounded-2xl shadow-lg border-2 border-gray-200">
            <h3 className="text-xl font-black text-gray-900 mb-6 border-b-2 pb-2">💰 Métodos de Pago</h3>
            <div className="space-y-4">
              <div className="flex justify-between items-center p-4 bg-gray-50 rounded-xl border-2 border-gray-200">
                <span className="font-black text-gray-700 text-lg">EFECTIVO</span>
                <span className="font-black text-green-700 text-2xl">{stats.efectivo.toFixed(2)} €</span>
              </div>
              <div className="flex justify-between items-center p-4 bg-gray-50 rounded-xl border-2 border-gray-200">
                <span className="font-black text-gray-700 text-lg">BIZUM</span>
                <span className="font-black text-blue-600 text-2xl">{stats.bizum.toFixed(2)} €</span>
              </div>
              <div className="flex justify-between items-center p-4 bg-gray-50 rounded-xl border-2 border-gray-200">
                <span className="font-black text-gray-700 text-lg">TARJETA</span>
                <span className="font-black text-gray-900 text-2xl">{stats.tarjeta.toFixed(2)} €</span>
              </div>
            </div>
          </div>

          <div className="bg-white p-8 rounded-2xl shadow-lg border-2 border-gray-200">
            <h3 className="text-xl font-black text-gray-900 mb-6 border-b-2 pb-2">🔥 Top 5 Más Vendidos</h3>
            {stats.topProductos.length === 0 ? <p className="text-gray-500 font-bold">Aún no hay ventas.</p> : (
              <div className="space-y-3">
                {stats.topProductos.map(([nombre, cantidad], index) => (
                  <div key={nombre} className="flex justify-between items-center p-3">
                    <span className="font-black text-gray-800 text-lg">
                      <span className="text-orange-500 mr-2">#{index + 1}</span> {nombre}
                    </span>
                    <span className="bg-orange-100 text-orange-800 px-4 py-1 rounded-lg font-black border-2 border-orange-200">
                      {cantidad} ud.
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      </div>
    </main>
  )
}