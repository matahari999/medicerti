import test from 'node:test'
import assert from 'node:assert/strict'
import { draftMinutes, minuteFields, parseRequest } from '../lib/documentRequest.ts'

test('요청 문장에서 제목과 유형 인식', () => {
  assert.deepEqual(parseRequest('운영위원회 회의록 만들어줘'), { title: '운영위원회 회의록', type: 'other' })
  assert.deepEqual(parseRequest('감염관리 규정집 만들어 주세요.'), { title: '감염관리 규정집', type: 'regulation' })
  assert.equal(parseRequest('감염관리 점검표'), null)
})

test('실제 메모를 보존하고 누락된 사실을 임의로 채우지 않음', () => {
  const text = draftMinutes('기관명', '운영위원회 회의록', { 안건: '회의 일정 검토', 참석자: ' ' })
  assert.ok(text.includes('회의 일정 검토'))
  assert.equal(text.match(/\[확인 필요\]/g)?.length, minuteFields.length - 1)
})
