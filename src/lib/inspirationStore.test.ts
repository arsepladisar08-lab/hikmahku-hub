import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CURATED_INSPIRATION_SEEDS,
  deriveInspirationBoard,
  encodeInspoDelete,
  encodeInspoPost,
  encodeInspoReact,
  formatInspirationActivityLabel,
  isInspirationSystemComment
} from './inspirationStore';

test('user can add a new inspiration post and it appears at the top of the board', () => {
  const postBody = encodeInspoPost({
    id: 'inspo-1',
    category: 'Quotes',
    title: 'Tetap Semangat Produksi',
    body: 'Setiap frame yang rapi adalah amal jariyah ilmu.',
    tone: 'lime',
    author_name: 'Rafi Ahmad',
    author_email: 'rafi@hikmahku.internal',
    created_at: '2026-04-10T10:00:00.000Z'
  });

  const board = deriveInspirationBoard({
    activityRecords: [
      {
        body: postBody,
        created_at: '2026-04-10T10:00:00.000Z',
        actor_email: 'rafi@hikmahku.internal',
        actor_name: 'Rafi Ahmad'
      }
    ],
    currentUserEmail: 'rafi@hikmahku.internal',
    currentUserRole: 'MEMBER'
  });

  assert.equal(board.items[0].id, 'inspo-1');
  assert.equal(board.items[0].title, 'Tetap Semangat Produksi');
  assert.equal(board.items[0].canDelete, true);
  assert.equal(board.items.length, CURATED_INSPIRATION_SEEDS.length + 1);
  assert.equal(board.participants.length, 1);
  assert.equal(board.participants[0].name, 'Rafi Ahmad');
});

test('user can withdraw/delete their own post and it disappears along with participant entry', () => {
  const postBody = encodeInspoPost({
    id: 'inspo-del-1',
    category: 'Hiburan',
    title: 'Kopi dulu sebelum revisi',
    body: 'Jangan lupa istirahat sejenak.',
    tone: 'cream',
    author_name: 'Dina',
    author_email: 'dina@hikmahku.internal',
    created_at: '2026-04-10T10:00:00.000Z'
  });
  const delBody = encodeInspoDelete({ target_id: 'inspo-del-1' });

  const board = deriveInspirationBoard({
    activityRecords: [
      {
        body: postBody,
        created_at: '2026-04-10T10:00:00.000Z',
        actor_email: 'dina@hikmahku.internal',
        actor_name: 'Dina'
      },
      {
        body: delBody,
        created_at: '2026-04-10T10:05:00.000Z',
        actor_email: 'dina@hikmahku.internal',
        actor_name: 'Dina'
      }
    ],
    currentUserEmail: 'dina@hikmahku.internal',
    currentUserRole: 'MEMBER'
  });

  assert.equal(board.items.some((i) => i.id === 'inspo-del-1'), false);
  assert.equal(board.participants.length, 0);
});

test('user can add and later remove their reaction on a card (participation toggle)', () => {
  const targetId = CURATED_INSPIRATION_SEEDS[0].id;
  const baseLikes = CURATED_INSPIRATION_SEEDS[0].base_likes;

  const addReact = encodeInspoReact({
    target_id: targetId,
    action: 'add',
    reactor_email: 'siti@hikmahku.internal',
    reactor_name: 'Siti Rahma'
  });

  const afterAdd = deriveInspirationBoard({
    activityRecords: [
      {
        body: addReact,
        created_at: '2026-04-10T11:00:00.000Z',
        actor_email: 'siti@hikmahku.internal',
        actor_name: 'Siti Rahma'
      }
    ],
    currentUserEmail: 'siti@hikmahku.internal'
  });

  const cardAfterAdd = afterAdd.items.find((i) => i.id === targetId)!;
  assert.equal(cardAfterAdd.likesCount, baseLikes + 1);
  assert.equal(cardAfterAdd.likedByMe, true);
  assert.equal(afterAdd.participants.length, 1);

  const removeReact = encodeInspoReact({
    target_id: targetId,
    action: 'remove',
    reactor_email: 'siti@hikmahku.internal',
    reactor_name: 'Siti Rahma'
  });

  const afterRemove = deriveInspirationBoard({
    activityRecords: [
      {
        body: addReact,
        created_at: '2026-04-10T11:00:00.000Z',
        actor_email: 'siti@hikmahku.internal',
        actor_name: 'Siti Rahma'
      },
      {
        body: removeReact,
        created_at: '2026-04-10T11:02:00.000Z',
        actor_email: 'siti@hikmahku.internal',
        actor_name: 'Siti Rahma'
      }
    ],
    currentUserEmail: 'siti@hikmahku.internal'
  });

  const cardAfterRemove = afterRemove.items.find((i) => i.id === targetId)!;
  assert.equal(cardAfterRemove.likesCount, baseLikes);
  assert.equal(cardAfterRemove.likedByMe, false);
  assert.equal(afterRemove.participants.length, 0);
});

test('non-author member cannot delete another user post, while LEAD/ADMIN can moderate', () => {
  const postBody = encodeInspoPost({
    id: 'inspo-other',
    category: 'Visual',
    title: 'Referensi Layout',
    body: 'Grid 12 kolom sangat membantu konsistensi visual.',
    tone: 'sky',
    author_name: 'Zaid',
    author_email: 'zaid@hikmahku.internal',
    created_at: '2026-04-10T12:00:00.000Z'
  });

  const asMember = deriveInspirationBoard({
    activityRecords: [
      {
        body: postBody,
        created_at: '2026-04-10T12:00:00.000Z',
        actor_email: 'zaid@hikmahku.internal',
        actor_name: 'Zaid'
      }
    ],
    currentUserEmail: 'budi@hikmahku.internal',
    currentUserRole: 'MEMBER'
  });
  assert.equal(asMember.items[0].canDelete, false);

  const asLead = deriveInspirationBoard({
    activityRecords: [
      {
        body: postBody,
        created_at: '2026-04-10T12:00:00.000Z',
        actor_email: 'zaid@hikmahku.internal',
        actor_name: 'Zaid'
      }
    ],
    currentUserEmail: 'lead@hikmahku.internal',
    currentUserRole: 'LEAD'
  });
  assert.equal(asLead.items[0].canDelete, true);
});

test('formats system inspiration comments into clean human-readable activity text', () => {
  const post = encodeInspoPost({
    id: 'p1',
    category: 'Quotes',
    title: 'Langkah Kecil Bermakna',
    body: 'Mulai saja dulu.',
    tone: 'forest',
    author_name: 'Alya',
    author_email: 'alya@hikmahku.internal',
    created_at: '2026-04-10T12:00:00.000Z'
  });
  assert.equal(isInspirationSystemComment(post), true);
  assert.match(formatInspirationActivityLabel(post) || '', /Menambahkan inspirasi \(Quotes\)/);
  assert.equal(isInspirationSystemComment('Komentar tugas biasa'), false);
});
