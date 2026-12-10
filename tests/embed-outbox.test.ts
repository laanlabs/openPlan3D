import { describe, expect, it } from 'vitest';
import { createOutbox, planContent } from '$lib/embed/outbox';

function harness(interval = 1000) {
  let time = 0;
  let timer: { run: () => void; at: number } | null = null;
  const sent: { kind: string; revision: number; content: string; at: number }[] = [];
  const outbox = createOutbox({
    interval,
    now: () => time,
    setTimer: (run, ms) => (timer = { run, at: time + ms }),
    clearTimer: () => { timer = null; },
    send: (kind, revision, content) => sent.push({ kind, revision, content, at: time }),
  });
  const advance = (ms: number) => {
    const end = time + ms;
    while (timer && timer.at <= end) { const due = timer; timer = null; time = due.at; due.run(); }
    time = end;
  };
  return { outbox, sent, advance, pending: () => timer !== null };
}

describe('changed and done', () => {
  it('sends nothing before a plan was loaded', () => {
    const { outbox, sent } = harness();
    outbox.saved('a'); outbox.done('a');
    expect(sent).toEqual([]);
  });

  it('does not report the plan the host just loaded', () => {
    const { outbox, sent, advance } = harness();
    outbox.reset('loaded');
    outbox.saved('loaded');
    advance(5000);
    expect(sent).toEqual([]);
  });

  it('sends the first change at once, with revision 1', () => {
    const { outbox, sent } = harness();
    outbox.reset('a');
    outbox.saved('b');
    expect(sent).toEqual([{ kind: 'changed', revision: 1, content: 'b', at: 0 }]);
  });

  it('sends at most one changed per second and always ends with the latest plan', () => {
    const { outbox, sent, advance } = harness();
    outbox.reset('a');
    outbox.saved('b');
    advance(100); outbox.saved('c');
    advance(100); outbox.saved('d');
    advance(100); outbox.saved('e');
    expect(sent.map(m => m.content)).toEqual(['b']);
    advance(5000);
    expect(sent.map(m => [m.content, m.revision, m.at])).toEqual([['b', 1, 0], ['e', 2, 1000]]);
    for (let i = 1; i < sent.length; i++) expect(sent[i].at - sent[i - 1].at).toBeGreaterThanOrEqual(1000);
  });

  it('holds the rate over a long burst of saves', () => {
    const { outbox, sent, advance } = harness();
    outbox.reset('start');
    for (let i = 0; i < 100; i++) { outbox.saved(`plan-${i}`); advance(73); }
    advance(2000);
    expect(sent.at(-1)!.content).toBe('plan-99');
    expect(sent.map(m => m.revision)).toEqual(sent.map((_, i) => i + 1));
    for (let i = 1; i < sent.length; i++) expect(sent[i].at - sent[i - 1].at).toBeGreaterThanOrEqual(1000);
    expect(sent.length).toBeLessThanOrEqual(9);
  });

  it('sends at once again after a quiet second', () => {
    const { outbox, sent, advance } = harness();
    outbox.reset('a');
    outbox.saved('b'); advance(1000); outbox.saved('c');
    expect(sent.map(m => m.at)).toEqual([0, 1000]);
  });

  it('does not send a plan equal to the last one sent', () => {
    const { outbox, sent, advance } = harness();
    outbox.reset('a');
    outbox.saved('b'); advance(3000);
    outbox.saved('b'); advance(3000);
    expect(sent).toHaveLength(1);
  });

  it('drops a waiting change when the plan returns to what the host has', () => {
    const { outbox, sent, advance, pending } = harness();
    outbox.reset('a');
    outbox.saved('b');            // sent
    advance(200); outbox.saved('c'); // waits
    advance(200); outbox.saved('b'); // undo: the host already has b
    expect(pending()).toBe(false);
    advance(5000);
    expect(sent.map(m => m.content)).toEqual(['b']);
  });

  it('done is sent at once, also for an unchanged plan, and takes the next revision', () => {
    const { outbox, sent, advance } = harness();
    outbox.reset('a');
    outbox.done('a');
    expect(sent).toEqual([{ kind: 'done', revision: 1, content: 'a', at: 0 }]);
    outbox.saved('b'); advance(100); outbox.saved('c'); advance(100);
    outbox.done('c');
    advance(5000);
    expect(sent.map(m => [m.kind, m.revision, m.content])).toEqual([['done', 1, 'a'], ['changed', 2, 'b'], ['done', 3, 'c']]);
  });

  it('does not repeat as changed what done already carried', () => {
    const { outbox, sent, advance } = harness();
    outbox.reset('a');
    outbox.done('b');
    outbox.saved('b');
    advance(5000);
    expect(sent).toHaveLength(1);
  });

  it('starts the revision at 1 again after each load and forgets what was waiting', () => {
    const { outbox, sent, advance } = harness();
    outbox.reset('a');
    outbox.saved('b'); advance(100); outbox.saved('c');
    outbox.reset('x');
    advance(5000);
    expect(sent.map(m => m.content)).toEqual(['b']);
    outbox.saved('y');
    expect(sent.at(-1)).toMatchObject({ revision: 1, content: 'y' });
    expect(outbox.revision).toBe(1);
  });

  it('flush sends what is waiting before another plan takes over', () => {
    const { outbox, sent, advance } = harness();
    outbox.reset('a');
    outbox.saved('b'); advance(100); outbox.saved('c');
    outbox.flush();
    expect(sent.map(m => [m.content, m.revision])).toEqual([['b', 1], ['c', 2]]);
    outbox.flush();
    advance(5000);
    expect(sent).toHaveLength(2);
  });

  it('pause holds back what is waiting and what is saved; resume sends the latest, reset forgets it', () => {
    const { outbox, sent, advance } = harness();
    outbox.reset('a');
    outbox.saved('b'); advance(100); outbox.saved('c');
    outbox.pause();
    advance(5000); outbox.saved('d'); advance(5000);
    expect(sent.map(m => m.content)).toEqual(['b']);
    outbox.resume();
    expect(sent.map(m => [m.content, m.revision])).toEqual([['b', 1], ['d', 2]]);
    outbox.saved('e'); outbox.pause(); outbox.reset('x'); outbox.resume();
    advance(5000);
    expect(sent).toHaveLength(2);
    outbox.saved('y');
    expect(sent.at(-1)).toMatchObject({ content: 'y', revision: 1 });
  });

  it('sends nothing after stop', () => {
    const { outbox, sent, advance } = harness();
    outbox.reset('a');
    outbox.saved('b'); advance(100); outbox.saved('c');
    outbox.stop();
    advance(5000); outbox.saved('d'); outbox.done('d');
    expect(sent).toHaveLength(1);
  });
});

describe('planContent', () => {
  it('ignores the time of the last edit and nothing else', () => {
    const plan: Record<string, unknown> = { id: 'p', name: 'Plan', updatedAt: new Date(1), floors: [{ walls: [1] }] };
    expect(planContent(plan)).toBe(planContent({ ...plan, updatedAt: new Date(2) }));
    expect(planContent(plan)).not.toBe(planContent({ ...plan, name: 'Other' }));
    expect(JSON.parse(planContent(plan))).toEqual({ id: 'p', name: 'Plan', updatedAt: null, floors: [{ walls: [1] }] });
  });
});
