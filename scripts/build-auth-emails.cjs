// HTML compatível com clientes de e-mail: tabelas, estilos inline e sem imagens externas.
const fs=require('node:fs'),path=require('node:path');
const variants={
  confirmation:{label:'CONFIRMAÇÃO DE CADASTRO',title:'Seu primeiro passo para<br>fazer a diferença.',intro:'Falta pouco para ativar sua conta no Alerta Queimada. Digite o código abaixo na tela de cadastro para confirmar seu e-mail.',codeLabel:'SEU CÓDIGO DE CONFIRMAÇÃO',note:'Se você não criou uma conta, ignore este e-mail. Nenhuma ação é necessária.'},
  recovery:{label:'SEGURANÇA DA CONTA',title:'Vamos recuperar<br>seu acesso.',intro:'Recebemos um pedido para redefinir sua senha no Alerta Queimada. Digite o código abaixo na tela de recuperação para continuar.',codeLabel:'SEU CÓDIGO DE RECUPERAÇÃO',note:'Não pediu uma nova senha? Ignore esta mensagem. Sua senha permanece a mesma.'}
};
for(const [name,v] of Object.entries(variants)){
const html=`<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>Alerta Queimada — Fire Force</title></head>
<body style="margin:0;padding:0;background:#f3f1ed;color:#252a26;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
<div style="display:none;font-size:1px;color:#f3f1ed;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">Seu código de uso único chegou. Ele é válido por 5 minutos.</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f3f1ed;"><tr><td align="center" style="padding:32px 16px;">
<!--[if mso]><table role="presentation" width="600"><tr><td><![endif]-->
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background:#ffffff;border:1px solid #e1e3dc;border-radius:18px;overflow:hidden;">
<tr><td style="height:6px;background:#e8622c;font-size:1px;line-height:6px;">&nbsp;</td></tr>
<tr><td style="padding:30px 32px;background:#172b22;">
<p style="margin:0 0 6px;color:#ffffff;font-size:23px;font-weight:700;letter-spacing:-.5px;">Alerta<span style="color:#ff9c67;">Queimada</span></p>
<p style="margin:0;color:#c5d3c8;font-size:11px;font-weight:700;letter-spacing:2px;">FIRE FORCE &nbsp;/&nbsp; MATO GROSSO</p>
</td></tr>
<tr><td style="padding:34px 32px 28px;">
<p style="margin:0 0 14px;color:#a63e14;font-size:10px;font-weight:700;letter-spacing:1.7px;">${v.label}</p>
<h1 style="margin:0 0 18px;font-size:30px;line-height:1.2;font-weight:700;letter-spacing:-.7px;color:#172b22;">${v.title}</h1>
<p style="margin:0 0 26px;font-size:15px;line-height:1.7;color:#555e57;">${v.intro}</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#fff6ef;border:1px solid #f0cdb5;border-radius:12px;"><tr><td align="center" style="padding:24px 12px;">
<p style="margin:0 0 14px;color:#8f3d1a;font-size:10px;font-weight:700;letter-spacing:1.4px;">${v.codeLabel}</p>
<p style="margin:0;color:#172b22;font-family:'Courier New',Courier,monospace;font-size:36px;font-weight:700;letter-spacing:8px;white-space:nowrap;">{{ .Token }}</p>
<p style="margin:14px 0 0;color:#6b5b4e;font-size:12px;line-height:1.5;">Válido por <strong>5 minutos</strong> &nbsp;·&nbsp; Uso único</p>
</td></tr></table>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td style="padding:22px 0 0;">
<p style="margin:0 0 6px;color:#263d2d;font-size:13px;font-weight:700;">Seu código é pessoal. Proteja seu acesso.</p>
<p style="margin:0;color:#667066;font-size:12px;line-height:1.7;">Nunca compartilhe este código. Nossa equipe não solicita códigos por telefone, mensagem ou e-mail.</p>
</td></tr></table>
</td></tr>
<tr><td style="padding:22px 32px;background:#f8f9f5;border-top:1px solid #e7e9e1;">
<p style="margin:0 0 10px;color:#5d665d;font-size:12px;line-height:1.7;">${v.note}</p>
<p style="margin:0;color:#687168;font-size:11px;line-height:1.6;">Mensagem automática do Alerta Queimada. Não responda a este e-mail.</p>
</td></tr></table>
<!--[if mso]></td></tr></table><![endif]-->
<p style="max-width:540px;margin:20px auto 0;color:#687168;font-size:11px;line-height:1.7;text-align:center;">Informação que protege. Comunidade que cuida.<br>Alerta Queimada &nbsp;·&nbsp; Fire Force</p>
</td></tr></table></body></html>`;
fs.writeFileSync(path.join(__dirname,'../supabase/templates',name+'.html'),html+'\n');
}
