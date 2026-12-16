import { it } from 'vitest';
import { jugarFragmento } from './fragmento.ts';

it('equilibrio, fragmento 2', () => jugarFragmento(2), 900_000);
