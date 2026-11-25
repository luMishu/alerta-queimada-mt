-- Relato em áudio: o bucket privado passa a aceitar os formatos gravados pelo navegador
-- (webm/ogg no Chrome/Firefox, mp4 no Safari). O arquivo é registrado em midias_denuncia
-- como tipo_midia 'audio' (já previsto na constraint) e segue as mesmas regras de leitura:
-- denunciante da conta, bombeiro e administrador, por link assinado de curta duração.
update storage.buckets
set allowed_mime_types = array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime','audio/webm','audio/ogg','audio/mp4']
where id = 'denuncias';
