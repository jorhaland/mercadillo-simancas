import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function POST(request) {
  try {
    const { username, password, role } = await request.json()
    const emailFalso = `${username.toLowerCase().trim()}@simancas.com`

    // Se crea el cliente Admin de forma segura SOLO en el servidor
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey)

    // 1. Crear usuario en Auth
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: emailFalso,
      password: password,
      email_confirm: true
    })

    if (authError) throw authError

    // 2. Insertar en nuestra tabla de perfiles
    const { error: profileError } = await supabaseAdmin.from('profiles').insert([{
      id: authData.user.id,
      username: username.toLowerCase().trim(),
      role: role
    }])

    if (profileError) throw profileError

    return NextResponse.json({ success: true })
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }
}