import { it } from 'vitest';
import { jugarFragmento } from './fragmento.ts';

it('equilibrio, fragmento 7', () => jugarFragmento(7), 900_000);
