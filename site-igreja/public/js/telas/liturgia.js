import { ordem } from '../pecas.js';
import { aba } from './escalas.js';

export const montar = aba({
  parte: 'liturgia',
  titulo: 'Liturgia',
  passadas: 'Liturgias passadas',
  nome: 'liturgia',
  ver: ordem,
  aparece: (e) => e.liturgia.length > 0,
  dobra: true,
});
