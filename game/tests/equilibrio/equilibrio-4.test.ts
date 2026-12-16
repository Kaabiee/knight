import { it } from 'vitest';
import { jugarFragmento } from './fragmento.ts';

it('equilibrio, fragmento 4', () => jugarFragmento(4), 900_000);
