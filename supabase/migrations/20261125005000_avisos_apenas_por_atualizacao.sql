-- Voltamos ao envio automático da confirmação e das mudanças de situação.
-- Históricos e avisos já enfileirados são preservados.
drop function if exists public.enfileirar_mensagem_denuncia(uuid,uuid,text);
