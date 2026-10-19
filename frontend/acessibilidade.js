/* Melhorias compartilhadas de navegação, formulários e avisos de urgência. */
(() => {
  const main = document.querySelector('main');
  if (main) {
    main.id ||= 'conteudo-principal';
    main.tabIndex = -1;
    const skip = document.createElement('a');
    skip.className = 'skip-link'; skip.href = '#' + main.id;
    skip.textContent = 'Pular para o conteúdo'; document.body.prepend(skip);
  }
  document.querySelectorAll('.toast, #toast').forEach(el => {
    el.setAttribute('role','status'); el.setAttribute('aria-live','polite');
    el.setAttribute('aria-atomic','true');
  });
  document.querySelectorAll('.chips, .radio-group').forEach((group, index) => {
    const buttons = [...group.querySelectorAll('.chip, .radio-pill')];
    if (!buttons.length) return;
    group.setAttribute('role','radiogroup');
    const label = group.previousElementSibling;
    if (label?.matches('.section-label')) {
      label.id ||= `opcoes-titulo-${index}`; group.setAttribute('aria-labelledby',label.id);
    } else if (group.id === 'riskGroup') group.setAttribute('aria-label','Há pessoas ou animais em risco?');
    else group.setAttribute('aria-label','Escolha uma opção');
    const sync = () => buttons.forEach(button => {
      const active = button.classList.contains('active');
      button.setAttribute('role','radio'); button.setAttribute('aria-checked',String(active));
      button.tabIndex = active || !buttons.some(b=>b.classList.contains('active')) && button===buttons[0] ? 0 : -1;
    });
    sync();
    new MutationObserver(sync).observe(group,{subtree:true,attributes:true,attributeFilter:['class']});
    group.addEventListener('keydown',event => {
      const current = buttons.indexOf(document.activeElement);
      if (current<0 || !['ArrowRight','ArrowLeft','ArrowUp','ArrowDown','Home','End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key==='Home' ? 0 : event.key==='End' ? buttons.length-1 : (current+(['ArrowRight','ArrowDown'].includes(event.key)?1:-1)+buttons.length)%buttons.length;
      buttons[next].click(); buttons[next].focus();
    });
  });
  document.querySelectorAll('.check-item').forEach(item => {
    // Itens sem checkbox nativo usam o comportamento de checkbox acessível.
    if(item.querySelector('input')) return;
    item.tabIndex=0; item.setAttribute('role','checkbox');
    const sync=()=>item.setAttribute('aria-checked',String(item.classList.contains('checked')));
    sync(); new MutationObserver(sync).observe(item,{attributes:true,attributeFilter:['class']});
    item.addEventListener('keydown',e=>{if(e.key===' ' || e.key==='Enter'){e.preventDefault();item.click()}});
  });
  document.querySelectorAll('.field').forEach((field,index) => {
    const input=field.querySelector('input,textarea,select');
    if(!input) return;
    const descriptions=[...field.querySelectorAll('.field-hint,.field-error-msg')];
    const ids=new Set((input.getAttribute('aria-describedby')||'').split(' ').filter(Boolean));
    descriptions.forEach((el,i)=>{el.id ||= `campo-ajuda-${index}-${i}`;ids.add(el.id)});
    if(ids.size) input.setAttribute('aria-describedby',[...ids].join(' '));
    const sync=()=>input.setAttribute('aria-invalid',String(field.classList.contains('error')));
    sync();new MutationObserver(sync).observe(field,{attributes:true,attributeFilter:['class']});
  });
  document.querySelectorAll('form').forEach(form=>form.addEventListener('submit',()=>{
    // Os validadores existentes exibem os erros durante o mesmo evento.
    queueMicrotask(()=>{
      const first=form.querySelector('.field.error input,.field.error select,.field.error textarea,.radio-group.error button,.chips.error button');
      if(first){
        let parent=first.parentElement;
        while(parent){if(parent.tagName==='DETAILS')parent.open=true;parent=parent.parentElement}
        first.focus();
      }
      else if(form.querySelector('#lgpdError')?.style.display==='block') form.querySelector('#lgpdConsent')?.focus();
    });
  }));
  document.querySelectorAll('label.upload[for]').forEach(label=>{
    const input=document.getElementById(label.htmlFor);
    if(!input) return;
    label.tabIndex=0;label.setAttribute('role','button');
    label.addEventListener('keydown',event=>{
      if(event.key==='Enter' || event.key===' '){event.preventDefault();input.click()}
    });
  });
  document.addEventListener('keydown',event=>{
    const menu=document.getElementById('mainNav');
    const button=document.getElementById('menuBtn');
    if(event.key==='Escape' && menu?.classList.contains('open') && button){
      menu.classList.remove('open');button.setAttribute('aria-expanded','false');button.focus();
    }
  });
  const risk=document.getElementById('riskGroup');
  const warning=document.getElementById('riskEmergency');
  if(risk && warning){
    const sync=()=>{warning.hidden=!risk.querySelector('[data-value="sim"].active')};
    sync();new MutationObserver(sync).observe(risk,{subtree:true,attributes:true,attributeFilter:['class']});
  }
})();
