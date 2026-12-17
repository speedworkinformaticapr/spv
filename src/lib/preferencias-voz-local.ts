// Ajustes finos da voz que ainda não têm coluna no banco: o tom e a voz exata
// do navegador. Ficam neste aparelho (localStorage), por professor, porque a
// lista de vozes muda de um navegador para outro.

import type { TomVoz } from '@/lib/speech'

export interface AjustesVozLocais {
  tom: TomVoz
  vozNome: string | null
}

const PADRAO: AjustesVozLocais = { tom: 'normal', vozNome: null }
const TONS_VALIDOS: TomVoz[] = ['grave', 'normal', 'agudo']

const chave = (professorId: string) => `spv.voz.${professorId}`

export function carregarAjustesLocais(professorId: string): AjustesVozLocais {
  try {
    const bruto = localStorage.getItem(chave(professorId))
    if (!bruto) return { ...PADRAO }
    const lido = JSON.parse(bruto) as Partial<AjustesVozLocais>
    return {
      tom: TONS_VALIDOS.includes(lido.tom as TomVoz) ? (lido.tom as TomVoz) : 'normal',
      vozNome: typeof lido.vozNome === 'string' && lido.vozNome ? lido.vozNome : null,
    }
  } catch {
    return { ...PADRAO }
  }
}

export function salvarAjustesLocais(professorId: string, ajustes: AjustesVozLocais): void {
  try {
    localStorage.setItem(chave(professorId), JSON.stringify(ajustes))
  } catch {
    // Sem localStorage (modo privado antigo): o ajuste vale só nesta visita.
  }
}
