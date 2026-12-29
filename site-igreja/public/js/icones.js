// Desenhos do site. Os primeiros têm o nome da rota da tela que representam;
// os do culto têm o nome do tipo de momento da liturgia.
import { html } from './base.js';

const DESENHOS = {
  inicio: html`<path d="M3 11l9-8 9 8v10h-6v-6H9v6H3z"/>`,
  agenda: html`<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 2.5V7M16 2.5V7"/>`,
  escalas: html`<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.5c2.2.8 3.5 2.6 3.5 5.5"/>`,
  liturgia: html`<path d="M5 3h14v18H5zM9 8h6M9 12h6M9 16h3.5"/>`,
  anuncios: html`<path d="M4 9.5v5h3l9 4.5V5L7 9.5zM19.5 9a4 4 0 0 1 0 6M8 14.8V20h3v-3.6"/>`,
  aniversariantes: html`<path d="M4 21v-8h16v8M2 21h20M4 16.5c2 1.5 3.3 1.5 5.3 0 2 1.5 3.4 1.5 5.4 0 2 1.5 3.3 1.5 5.3 0M12 13V8.5M12 6c1.2-1.2 1-2.3 0-3.8-1 1.5-1.2 2.6 0 3.8z"/>`,
  visitantes: html`<circle cx="10" cy="8" r="4"/><path d="M3 21c0-4.5 3-7 7-7s7 2.5 7 7M19 7v6M16 10h6"/>`,
  usuarios: html`<circle cx="8" cy="15.5" r="4.5"/><path d="M11.4 12.3L20 3.7M16.5 7.2l3 3"/>`,
  historico: html`<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>`,
  configuracoes: html`<path d="M10.4 5.3L10.6 2.5L13.4 2.5L13.6 5.3L15.7 6.1L17.7 4.3L19.7 6.3L17.9 8.3L18.7 10.4L21.5 10.6L21.5 13.4L18.7 13.6L17.9 15.7L19.7 17.7L17.7 19.7L15.7 17.9L13.6 18.7L13.4 21.5L10.6 21.5L10.4 18.7L8.3 17.9L6.3 19.7L4.3 17.7L6.1 15.7L5.3 13.6L2.5 13.4L2.5 10.6L5.3 10.4L6.1 8.3L4.3 6.3L6.3 4.3L8.3 6.1z"/><circle cx="12" cy="12" r="3"/>`,
  conta: html`<circle cx="12" cy="8" r="4.5"/><path d="M3.5 21c.5-4.5 4-7 8.5-7s8 2.5 8.5 7"/>`,
  sair: html`<path d="M14 4H5v16h9M10 12h11M17 8l4 4-4 4"/>`,

  recepcao: html`<path d="M3 21h18M6 21V3.5h8V21M14 6l4.5 1.5V21M11 12v1.5"/>`,
  hino: html`<circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/><path d="M9 18V6l11-2.5V16"/>`,
  musica: html`<rect x="9" y="2.5" width="6" height="11.5" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5M8.5 21.5h7"/>`,
  oracao: html`<path d="M12 3.5v11M12 3.5c-1.2 0-2 .9-2.1 2L9.4 11l-4.9 5.5L8.2 21l3.8-3.5 3.8 3.5 3.7-4.5L14.6 11l-.5-5.5c-.1-1.1-.9-2-2.1-2z"/>`,
  pregacao: html`<path d="M12 6c-2-1.6-5-2-9-2v14c4 0 7 .4 9 2 2-1.6 5-2 9-2V4c-4 0-7 .4-9 2zM12 6v14"/>`,
  outro: html`<circle cx="12" cy="12" r="3"/>`,

  banco: html`<ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>`,
  backup: html`<path d="M12 2.5l8 3v6c0 5-3.4 8.5-8 10-4.6-1.5-8-5-8-10v-6zM8.5 11.8l2.5 2.5 4.5-5"/>`,
  telao: html`<path d="M2.5 4h19M4.5 4v11h15V4M12 15v5.5M8 20.5h8"/>`,
  nuvem: html`<path d="M7 19a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 9.3a4.9 4.9 0 0 1-.5 9.7z"/>`,
  computador: html`<rect x="3" y="4" width="18" height="12.5" rx="2"/><path d="M12 16.5v4M8 20.5h8"/>`,
  pasta: html`<path d="M3 19.5V5h6.5l2 2.5H21v12z"/>`,
  baixar: html`<path d="M12 3.5v12M6.5 10L12 15.5l5.5-5.5M4 20.5h16"/>`,
  restaurar: html`<path d="M4 4v5.5h5.5M4.3 9.5A8.5 8.5 0 1 1 3.5 13"/>`,

  menu: html`<path d="M4 6.5h16M4 12h16M4 17.5h16"/>`,
  editar: html`<path d="M4 20l1.2-4.6L16.4 4.2a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L8.6 18.8zM14.2 6.4l3.4 3.4"/>`,
  excluir: html`<path d="M4 7h16M9 7V4h6v3M6 7l1 13.5h10L18 7M10 11v6M14 11v6"/>`,
  incluir: html`<path d="M12 5v14M5 12h14"/>`,
  buscar: html`<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>`,
  ordenar: html`<path d="M7.5 4v16M4 16.5L7.5 20l3.5-3.5M16.5 20V4M13 7.5L16.5 4 20 7.5"/>`,
  subir: html`<path d="M12 19.5v-15M5.5 11L12 4.5l6.5 6.5"/>`,
  descer: html`<path d="M12 4.5v15M5.5 13l6.5 6.5 6.5-6.5"/>`,
  copiar: html`<rect x="8.5" y="8.5" width="12" height="12" rx="2"/><path d="M15.5 8.5v-3a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/>`,
  local: html`<path d="M12 21.5s-7-6-7-11.5a7 7 0 0 1 14 0c0 5.5-7 11.5-7 11.5z"/><circle cx="12" cy="10" r="2.5"/>`,
  ver: html`<path d="M2 12c2.5-4.5 6-7 10-7s7.5 2.5 10 7c-2.5 4.5-6 7-10 7s-7.5-2.5-10-7z"/><circle cx="12" cy="12" r="3"/>`,
  anterior: html`<path d="M15 4.5l-7.5 7.5 7.5 7.5"/>`,
  proximo: html`<path d="M9 4.5l7.5 7.5-7.5 7.5"/>`,
  sim: html`<path d="M4.5 12.5l5 5L19.5 7"/>`,
};
// O momento da liturgia tem o mesmo assunto da tela.
DESENHOS.anuncio = DESENHOS.anuncios;
DESENHOS.aniversariante = DESENHOS.aniversariantes;

export const icone = (nome) => html`<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${DESENHOS[nome]}</svg>`;
