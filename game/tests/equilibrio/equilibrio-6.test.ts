import { it } from 'vitest';
import { jugarFragmento } from './fragmento.ts';

it('equilibrio, fragmento 6', () => jugarFragmento(6), 900_000);
