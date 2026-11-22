import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultAppearance,parseProfileAppearance} from '../src/profileAppearance.ts';

test('프로필 꾸미기 선택을 복원하고 이전 값은 기본 스타일로 처리한다',()=>{
  const selected={frame:'mint',badge:'meal',background:'lavender'};
  assert.deepEqual(parseProfileAppearance(JSON.stringify(selected)),selected);
  assert.deepEqual(parseProfileAppearance('{"frame":"retired","badge":"meal"}'),{...defaultAppearance,badge:'meal'});
  assert.deepEqual(parseProfileAppearance('invalid'),defaultAppearance);
});
