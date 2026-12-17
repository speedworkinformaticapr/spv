import { describe, expect, test, vi } from 'vitest'

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }))

import { responderLocal, type ContextoAssistente } from '@/services/assistente'

const ctx: ContextoAssistente = {
  nomeProfessor: 'Ana',
  nomeAssistente: 'Lia',
  escola: {
    id: '1',
    nome: 'EE Monteiro Lobato',
    municipio: 'Curitiba',
    uf: 'PR',
    codigo_inep: null,
  },
  turmas: [],
  agora: new Date(2026, 11, 17, 14, 30),
}

describe('responderLocal', () => {
  test.each([
    ['Quais são as minhas turmas?', /ainda não tem turmas/],
    ['Em qual escola eu estou?', /EE Monteiro Lobato/],
    ['Que dia é hoje?', /^Hoje é quinta-feira/],
    ['Que horas são?', /14:30/],
    ['Oi', /Olá, Ana/],
    ['Obrigada!', /De nada/],
  ])('responde na hora: %s', (pergunta, esperado) => {
    expect(responderLocal(pergunta, ctx)).toMatch(esperado)
  })

  test.each([
    'Planeje a aula de hoje',
    'Crie uma atividade para a turma A',
    'O que você sabe fazer?',
    'Escreva um recado para os pais da escola sobre a reunião de sexta-feira à tarde',
  ])('manda para a IA: %s', (pergunta) => {
    expect(responderLocal(pergunta, ctx)).toBeNull()
  })
})
