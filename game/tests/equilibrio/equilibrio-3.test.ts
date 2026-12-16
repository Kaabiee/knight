import { it } from 'vitest';
import { jugarFragmento } from './fragmento.ts';

it('equilibrio, fragmento 3', () => jugarFragmento(3), 900_000);
