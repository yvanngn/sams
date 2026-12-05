import { h } from '../ui/dom';
import { api, session } from '../api';
import { nav } from '../main';

export function loginScreen(el: HTMLElement) {
  let mode: 'login' | 'register' = session.pseudo ? 'login' : 'register';
  let pin = '';
  const pseudo = h('input', { class: 'input', id: 'pseudo', placeholder: 'Votre pseudo', maxlength: 20, autocomplete: 'username', value: session.pseudo, 'aria-label': 'Pseudo' });
  const dots = h('div', { class: 'pin-dots', 'aria-hidden': 'true' });
  const err = h('div', { class: 'err', role: 'alert' });
  const submit = h('button', { class: 'btn block big', 'data-testid': 'submit' }, '');
  const tabs = h('div', { class: 'tabs' });
  const hint = h('p', { class: 'muted', style: 'margin:0 0 6px' });

  const render = () => {
    dots.innerHTML = '';
    for (let i = 0; i < 6; i++) dots.append(h('i', { class: i < pin.length ? 'on' : '' }));
    submit.textContent = mode === 'login' ? 'Se connecter' : 'Créer mon profil';
    submit.disabled = pin.length < 4 || pseudo.value.trim().length < 3;
    tabs.innerHTML = '';
    tabs.append(
      h('button', { class: mode === 'login' ? 'on' : '', onclick: () => ((mode = 'login'), (err.textContent = ''), render()) }, 'J’ai un profil'),
      h('button', { class: mode === 'register' ? 'on' : '', onclick: () => ((mode = 'register'), (err.textContent = ''), render()) }, 'Nouveau profil'),
    );
    hint.textContent = mode === 'register' ? 'Choisissez un pseudo et un code PIN de 4 à 6 chiffres. Retenez-le bien !' : 'Entrez votre pseudo et votre code PIN.';
  };

  const key = (k: string) => {
    err.textContent = '';
    if (k === '⌫') pin = pin.slice(0, -1);
    else if (k === 'C') pin = '';
    else if (pin.length < 6) pin += k;
    render();
  };

  const go = async () => {
    if (submit.disabled) return;
    submit.disabled = true;
    try {
      const r = mode === 'login' ? await api.login(pseudo.value.trim(), pin) : await api.register(pseudo.value.trim(), pin);
      session.set(r.token, r.pseudo);
      nav.saves();
    } catch (e) {
      err.textContent = (e as Error).message;
      pin = '';
      render();
    }
  };
  submit.addEventListener('click', go);
  pseudo.addEventListener('input', () => render());
  const onKey = (e: KeyboardEvent) => {
    if (document.activeElement === pseudo) {
      if (e.key === 'Enter') (document.querySelector('.keypad button') as HTMLElement | null)?.focus();
      return;
    }
    if (/^\d$/.test(e.key)) key(e.key);
    if (e.key === 'Backspace') key('⌫');
    if (e.key === 'Enter') go();
  };
  window.addEventListener('keydown', onKey);

  const pad = h('div', { class: 'keypad' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].map((k) => h('button', { onclick: () => key(k), 'aria-label': k === '⌫' ? 'Effacer' : k === 'C' ? 'Tout effacer' : k }, k)));
  render();
  el.append(
    h('div', { class: 'page' },
      h('div', { class: 'wrap', style: 'max-width:460px' },
        h('div', { class: 'topbar-page' }, h('button', { class: 'icon-btn', onclick: () => nav.landing(), 'aria-label': 'Retour' }, '←'), h('h1', {}, 'Mon profil')),
        h('div', { class: 'card' },
          tabs,
          hint,
          h('div', { class: 'field' }, h('label', { for: 'pseudo' }, 'Pseudo'), pseudo),
          h('div', { class: 'field' }, h('label', {}, 'Code PIN'), dots, pad),
          err,
          submit,
        ),
      ),
    ),
  );
  return () => window.removeEventListener('keydown', onKey);
}
