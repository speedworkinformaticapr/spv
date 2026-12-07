// AVOID UPDATING THIS FILE DIRECTLY. It is automatically generated.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '17.1'
  }
  public: {
    Tables: {
      instituicoes: {
        Row: {
          ano_censo: number | null
          bairro: string | null
          categoria_privada: string | null
          cep: string | null
          cnpj_escola: string | null
          cnpj_mantenedora: string | null
          codigo_inep: string | null
          complemento: string | null
          criado_em: string
          criado_por: string | null
          dependencia_adm: string | null
          distrito: string | null
          email: string | null
          enriquecido_em: string | null
          id: string
          logradouro: string | null
          municipio: string
          nome: string
          numero: string | null
          origem: string
          porte: string | null
          situacao_funcionamento: string | null
          status: string
          telefone: string | null
          uf: string | null
        }
        ComputedFields: never
        Insert: {
          ano_censo?: number | null
          bairro?: string | null
          categoria_privada?: string | null
          cep?: string | null
          cnpj_escola?: string | null
          cnpj_mantenedora?: string | null
          codigo_inep?: string | null
          complemento?: string | null
          criado_em?: string
          criado_por?: string | null
          dependencia_adm?: string | null
          distrito?: string | null
          email?: string | null
          enriquecido_em?: string | null
          id?: string
          logradouro?: string | null
          municipio: string
          nome: string
          numero?: string | null
          origem?: string
          porte?: string | null
          situacao_funcionamento?: string | null
          status?: string
          telefone?: string | null
          uf?: string | null
        }
        Update: {
          ano_censo?: number | null
          bairro?: string | null
          categoria_privada?: string | null
          cep?: string | null
          cnpj_escola?: string | null
          cnpj_mantenedora?: string | null
          codigo_inep?: string | null
          complemento?: string | null
          criado_em?: string
          criado_por?: string | null
          dependencia_adm?: string | null
          distrito?: string | null
          email?: string | null
          enriquecido_em?: string | null
          id?: string
          logradouro?: string | null
          municipio?: string
          nome?: string
          numero?: string | null
          origem?: string
          porte?: string | null
          situacao_funcionamento?: string | null
          status?: string
          telefone?: string | null
          uf?: string | null
        }
        Relationships: []
      }
      professor_preferencias: {
        Row: {
          atualizado_em: string
          nome_assistente: string
          professor_id: string
          velocidade: string
          voz: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          nome_assistente?: string
          professor_id: string
          velocidade?: string
          voz?: string
        }
        Update: {
          atualizado_em?: string
          nome_assistente?: string
          professor_id?: string
          velocidade?: string
          voz?: string
        }
        Relationships: [
          {
            foreignKeyName: 'professor_preferencias_professor_id_fkey'
            columns: ['professor_id']
            isOneToOne: true
            referencedRelation: 'professores'
            referencedColumns: ['id']
          },
        ]
      }
      professores: {
        Row: {
          criado_em: string
          email: string
          id: string
          nome: string
          papel: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          email: string
          id: string
          nome: string
          papel?: string
        }
        Update: {
          criado_em?: string
          email?: string
          id?: string
          nome?: string
          papel?: string
        }
        Relationships: []
      }
      turmas: {
        Row: {
          ano_letivo: number
          criado_em: string
          disciplina: string
          id: string
          instituicao_id: string
          nome: string
          serie: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          ano_letivo: number
          criado_em?: string
          disciplina: string
          id?: string
          instituicao_id: string
          nome: string
          serie: string
          tenant_id: string
        }
        Update: {
          ano_letivo?: number
          criado_em?: string
          disciplina?: string
          id?: string
          instituicao_id?: string
          nome?: string
          serie?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'turmas_instituicao_id_fkey'
            columns: ['instituicao_id']
            isOneToOne: false
            referencedRelation: 'instituicoes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'turmas_tenant_id_fkey'
            columns: ['tenant_id']
            isOneToOne: false
            referencedRelation: 'professores'
            referencedColumns: ['id']
          },
        ]
      }
      vinculos: {
        Row: {
          ano_letivo: number
          criado_em: string
          id: string
          instituicao_id: string
          professor_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          ano_letivo: number
          criado_em?: string
          id?: string
          instituicao_id: string
          professor_id: string
          status?: string
        }
        Update: {
          ano_letivo?: number
          criado_em?: string
          id?: string
          instituicao_id?: string
          professor_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: 'vinculos_instituicao_id_fkey'
            columns: ['instituicao_id']
            isOneToOne: false
            referencedRelation: 'instituicoes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'vinculos_professor_id_fkey'
            columns: ['professor_id']
            isOneToOne: false
            referencedRelation: 'professores'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      buscar_catalogo_inep: {
        Args: { termo: string }
        Returns: {
          codigo_inep: string
          municipio: string
          nome: string
          uf: string
        }[]
      }
      buscar_escolas: {
        Args: { termo: string }
        Returns: {
          codigo_inep: string
          id: string
          municipio: string
          nome: string
          origem: string
          uf: string
        }[]
      }
      contar_catalogo_inep: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      consultar_catalogo_inep: {
        Args: {
          p_nome?: string | null
          p_municipio?: string | null
          p_uf?: string | null
          p_codigo?: string | null
          p_pagina?: number | null
          p_por_pagina?: number | null
        }
        Returns: {
          total: number
          total_paginas: number
          pagina: number
          codigo_inep: string
          nome: string
          municipio: string
          uf: string
          telefone: string | null
          dependencia_adm: string | null
          cep: string | null
          logradouro: string | null
          numero: string | null
          bairro: string | null
          situacao_funcionamento: string | null
          porte: string | null
          email: string | null
        }[]
      }
      normaliza_busca: { Args: { texto: string }; Returns: string }
      papel_atual: { Args: Record<PropertyKey, never>; Returns: string }
      papel_professor: { Args: { p_uid: string }; Returns: string }
      truncar_catalogo_inep: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      upsert_catalogo_inep: {
        Args: { lote: Json }
        Returns: {
          atualizadas: number
          inseridas: number
        }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  referencia: {
    Tables: {
      catalogo_inep: {
        Row: {
          codigo_inep: string
          nome: string
          cep: string | null
          logradouro: string | null
          numero: string | null
          complemento: string | null
          bairro: string | null
          distrito: string | null
          municipio: string
          uf: string
          telefone: string | null
          email: string | null
          dependencia_adm: string | null
          categoria_privada: string | null
          porte: string | null
          situacao_funcionamento: string | null
          cnpj_escola: string | null
          cnpj_mantenedora: string | null
          ano_censo: number | null
          importado_em: string
        }
        ComputedFields: never
        Insert: {
          codigo_inep: string
          nome: string
          cep?: string | null
          logradouro?: string | null
          numero?: string | null
          complemento?: string | null
          bairro?: string | null
          distrito?: string | null
          municipio: string
          uf: string
          telefone?: string | null
          email?: string | null
          dependencia_adm?: string | null
          categoria_privada?: string | null
          porte?: string | null
          situacao_funcionamento?: string | null
          cnpj_escola?: string | null
          cnpj_mantenedora?: string | null
          ano_censo?: number | null
          importado_em?: string
        }
        Update: {
          codigo_inep?: string
          nome?: string
          cep?: string | null
          logradouro?: string | null
          numero?: string | null
          complemento?: string | null
          bairro?: string | null
          distrito?: string | null
          municipio?: string
          uf?: string
          telefone?: string | null
          email?: string | null
          dependencia_adm?: string | null
          categoria_privada?: string | null
          porte?: string | null
          situacao_funcionamento?: string | null
          cnpj_escola?: string | null
          cnpj_mantenedora?: string | null
          ano_censo?: number | null
          importado_em?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema['Enums']
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
