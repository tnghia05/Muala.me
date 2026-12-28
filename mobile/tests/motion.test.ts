import * as assert from 'node:assert/strict';
import { test } from 'node:test';
import { projectedDistance, resistedDrag, shouldDismissSheet, productSection } from '../src/motion-math';

test('Một cú vuốt nhanh đóng bảng dù quãng kéo ngắn', () => {
  assert.equal(shouldDismissSheet(24, 720, 640), true);
  assert.equal(shouldDismissSheet(24, 0, 640), false);
  assert.equal(shouldDismissSheet(270, 0, 640), true);
});

test('Đảo chiều trước khi buông giữ bảng mở, không đóng khi chưa đo được chiều cao', () => {
  assert.equal(shouldDismissSheet(280, -390, 640), false);
  assert.equal(shouldDismissSheet(180, 500, 0), false);
  assert.equal(shouldDismissSheet(-10, 900, 640), false);
  assert.equal(projectedDistance(-330), -projectedDistance(330));
});

test('Kéo xuống theo ngón tay, kéo lên có lực cản và không vượt giới hạn', () => {
  assert.equal(resistedDrag(50, 640), 50);
  assert.ok(resistedDrag(-50, 640) > -50 && resistedDrag(-50, 640) < 0);
  assert.ok(resistedDrag(-10000, 640) > -640);
});

test('Tab sản phẩm đổi đúng ngưỡng sau khi trừ phần tiêu đề', () => {
  assert.equal(productSection(0, 60, 0, 0), 0);
  assert.equal(productSection(424, 60, 500, 840), 0);
  assert.equal(productSection(425, 60, 500, 840), 1);
  assert.equal(productSection(765, 60, 500, 840), 2);
  assert.equal(productSection(765, 60, 500, 960), 1);
});
