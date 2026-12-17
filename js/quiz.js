import { el } from './dom.js';
import { mountStaff, staffDescription } from './staff.js';
import { gradeQuiz, spellMidi } from './theory.js';

export function mountQuiz(container, lesson, onDone) {
  const root = el('div', { class: 'quiz', dataset: { testid: 'quiz' } });
  const count = el('p', { class: 'eyebrow', dataset: { testid: 'quiz-count' } });
  const prompt = el('h3', { id: 'quiz-prompt', tabindex: '-1' });
  const staffBox = el('div', { class: 'staff-scroll', dataset: { testid: 'quiz-staff' } });
  const choices = el('div', { class: 'choice-list', role: 'group', 'aria-labelledby': 'quiz-prompt' });
  const feedback = el('p', {
    class: 'feedback',
    role: 'status',
    tabindex: '-1',
    dataset: { testid: 'quiz-feedback' },
  });
  const score = el('div', { class: 'score-panel', dataset: { testid: 'quiz-score' } });
  const actions = el('div', { class: 'button-row', dataset: { testid: 'quiz-actions' } });
  root.append(
    el('h2', { text: 'Check yourself' }),
    count,
    prompt,
    staffBox,
    choices,
    feedback,
    score,
    actions,
  );
  container.replaceChildren(root);

  let index = 0;
  const selected = [];
  let locked = false;
  let finished = false;

  function renderQuestion(moveFocus) {
    const question = lesson.quiz[index];
    locked = false;
    finished = false;
    count.textContent = `Question ${index + 1} of ${lesson.quiz.length}`;
    prompt.textContent = question.prompt;
    feedback.textContent = '';
    feedback.className = 'feedback';
    score.replaceChildren();
    actions.replaceChildren();
    staffBox.replaceChildren();
    if (question.type === 'staff') {
      const spelled = spellMidi(question.midi, 'sharp');
      mountStaff(staffBox, {
        clef: question.clef,
        notes: [{ midi: question.midi, ...spelled, stem: true }],
        hideFromAt: true,
        description: staffDescription(question.midi, question.clef, { reveal: false }),
      });
    }
    choices.replaceChildren();
    question.choices.forEach((choice, choiceIndex) => {
      const button = el('button', {
        type: 'button',
        class: 'choice',
        text: choice,
        dataset: { testid: 'choice', choice: String(choiceIndex) },
        on: { click: () => answer(choiceIndex) },
      });
      choices.append(button);
    });
    if (moveFocus) prompt.focus();
  }

  function answer(choiceIndex) {
    if (locked) return;
    locked = true;
    const question = lesson.quiz[index];
    selected[index] = choiceIndex;
    const correct = choiceIndex === question.answer;
    const buttons = [...choices.querySelectorAll('button')];
    buttons.forEach((button, buttonIndex) => {
      button.disabled = true;
      if (buttonIndex === question.answer) button.classList.add('is-correct');
      if (buttonIndex === choiceIndex && !correct) button.classList.add('is-wrong');
    });
    const verdict = correct ? 'Yes.' : 'Not yet.';
    feedback.classList.add(correct ? 'is-good' : 'is-bad');
    const last = index === lesson.quiz.length - 1;
    if (last) {
      const result = gradeQuiz(lesson.quiz, selected);
      const saved = onDone(result);
      const saveNote = saved ? 'Saved on this browser.' : 'This browser did not keep the score.';
      feedback.textContent = `${verdict} ${question.explain} You got ${result.correct} of ${result.total}.`;
      score.append(
        el('p', { class: 'score-main', text: `You got ${result.correct} of ${result.total}.` }),
        el('p', { text: saveNote }),
      );
      const retry = el('button', {
        type: 'button',
        class: 'btn btn-primary',
        text: 'Try again',
        dataset: { testid: 'quiz-retry' },
        on: { click: retryQuiz },
      });
      actions.append(retry);
      if (lesson.id < 14) {
        actions.append(el('a', {
          class: 'btn btn-ghost',
          href: `#/lesson/${lesson.id + 1}`,
          text: 'Next lesson',
        }));
      } else {
        actions.append(el('a', { class: 'btn btn-ghost', href: '#/ear', text: 'Practice your ear' }));
      }
      finished = true;
      setTimeout(() => feedback.focus(), 0);
    } else {
      feedback.textContent = `${verdict} ${question.explain}`;
      actions.append(el('button', {
        type: 'button',
        class: 'btn btn-primary',
        text: 'Next question',
        dataset: { testid: 'quiz-next' },
        on: { click: () => { index += 1; renderQuestion(true); } },
      }));
      setTimeout(() => feedback.focus(), 0);
    }
  }

  function retryQuiz() {
    index = 0;
    selected.length = 0;
    renderQuestion();
  }

  renderQuestion();
  return () => container.replaceChildren();
}
