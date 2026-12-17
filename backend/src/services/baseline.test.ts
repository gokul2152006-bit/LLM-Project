import {describe,it,expect} from 'vitest';
import {baseline} from './baseline.js';
describe('baseline with synthetic test prices',()=>{it('calculates monthly cost',()=>expect(baseline(100000,1000,500,3,15)).toBe(1050));it('handles zero tokens',()=>expect(baseline(100,0,0,3,15)).toBe(0));it('rejects negative prices',()=>expect(()=>baseline(1,1,1,-1,1)).toThrow());});
