// Envia o áudio gravado para a função `transcrever` no Supabase e devolve o texto.

import { supabase } from '@/lib/supabase/client'

export class ErroTranscricao extends Error {}

export async function transcrever(audio: Blob): Promise<string> {
  const extensao = audio.type.includes('mp4') ? 'm4a' : audio.type.includes('ogg') ? 'ogg' : 'webm'
  const corpo = new FormData()
  corpo.append('audio', audio, `fala.${extensao}`)

  const { data, error } = await supabase.functions.invoke<{ texto?: string; erro?: string }>(
    'transcrever',
    { body: corpo },
  )
  if (error) {
    // A função devolve { erro } com uma mensagem pronta para mostrar
    let mensagem = 'Não consegui ouvir agora. Tente de novo ou escreva.'
    try {
      const ctx = (error as { context?: Response }).context
      const corpoErro = ctx ? ((await ctx.json()) as { erro?: string }) : null
      if (corpoErro?.erro) mensagem = corpoErro.erro
    } catch {
      // mantém a mensagem padrão
    }
    throw new ErroTranscricao(mensagem)
  }
  return (data?.texto ?? '').trim()
}
