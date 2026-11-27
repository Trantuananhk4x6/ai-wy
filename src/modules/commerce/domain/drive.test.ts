import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDomainError } from '@/shared/lib/errors';
import { buildDriveUrl, normalizeDriveAsset, parseDriveFileId } from './drive';

const SAMPLE_ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789';

test('parseDriveFileId trích xuất đúng ID thuần và mọi định dạng URL Google Drive', () => {
  assert.equal(parseDriveFileId(SAMPLE_ID), SAMPLE_ID);
  assert.equal(parseDriveFileId(`  ${SAMPLE_ID}  `), SAMPLE_ID);
  assert.equal(parseDriveFileId(`https://drive.google.com/file/d/${SAMPLE_ID}/view?usp=sharing`), SAMPLE_ID);
  assert.equal(parseDriveFileId(`https://drive.google.com/drive/folders/${SAMPLE_ID}?usp=drive_link`), SAMPLE_ID);
  assert.equal(parseDriveFileId(`https://drive.google.com/drive/u/0/folders/${SAMPLE_ID}`), SAMPLE_ID);
  assert.equal(parseDriveFileId(`https://docs.google.com/document/d/${SAMPLE_ID}/edit`), SAMPLE_ID);
  assert.equal(parseDriveFileId(`https://docs.google.com/spreadsheets/d/${SAMPLE_ID}/edit#gid=0`), SAMPLE_ID);
  assert.equal(parseDriveFileId(`https://docs.google.com/presentation/d/${SAMPLE_ID}/edit`), SAMPLE_ID);
  assert.equal(parseDriveFileId(`https://drive.google.com/open?id=${SAMPLE_ID}`), SAMPLE_ID);
  assert.equal(parseDriveFileId(`https://drive.google.com/uc?export=download&id=${SAMPLE_ID}`), SAMPLE_ID);
});

test('parseDriveFileId trả null cho giá trị rỗng hoặc không hợp lệ', () => {
  assert.equal(parseDriveFileId(null), null);
  assert.equal(parseDriveFileId(undefined), null);
  assert.equal(parseDriveFileId('   '), null);
  assert.equal(parseDriveFileId('short'), null);
  assert.equal(parseDriveFileId('https://example.com/not-drive'), null);
  assert.equal(parseDriveFileId('https://drive.google.com/open?id=short'), null);
});

test('buildDriveUrl ưu tiên URL https hợp lệ, ngược lại tạo link chuẩn', () => {
  assert.equal(
    buildDriveUrl(SAMPLE_ID, `  https://drive.google.com/drive/folders/${SAMPLE_ID}  `),
    `https://drive.google.com/drive/folders/${SAMPLE_ID}`,
  );
  assert.equal(buildDriveUrl(SAMPLE_ID, 'http://insecure.example/x'), `https://drive.google.com/file/d/${SAMPLE_ID}/view`);
  assert.equal(buildDriveUrl(SAMPLE_ID, null), `https://drive.google.com/file/d/${SAMPLE_ID}/view`);
});

test('normalizeDriveAsset xử lý rỗng, hợp lệ và ném INVALID_DRIVE_LINK khi sai', () => {
  assert.deepEqual(normalizeDriveAsset({}), { driveFileId: null, driveUrl: null, driveFileName: null });
  assert.deepEqual(normalizeDriveAsset({ driveUrl: '  ', driveFileId: null, driveFileName: 'ignored.pdf' }), {
    driveFileId: null,
    driveUrl: null,
    driveFileName: null,
  });

  assert.deepEqual(
    normalizeDriveAsset({
      driveUrl: `https://drive.google.com/drive/folders/${SAMPLE_ID}`,
      driveFileName: '  Bo-tai-lieu.zip  ',
    }),
    {
      driveFileId: SAMPLE_ID,
      driveUrl: `https://drive.google.com/drive/folders/${SAMPLE_ID}`,
      driveFileName: 'Bo-tai-lieu.zip',
    },
  );

  assert.deepEqual(normalizeDriveAsset({ driveFileId: SAMPLE_ID }), {
    driveFileId: SAMPLE_ID,
    driveUrl: `https://drive.google.com/file/d/${SAMPLE_ID}/view`,
    driveFileName: null,
  });

  assert.throws(
    () => normalizeDriveAsset({ driveUrl: 'https://example.com/invalid-link' }),
    (err: unknown) => isDomainError(err, 'INVALID_DRIVE_LINK'),
  );
});
