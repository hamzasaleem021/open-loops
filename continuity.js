// Shared by the PWA and the Vite build. Only saved loop changes are queued.
(() => {
  'use strict';
  function version(loop) {
    return loop && JSON.stringify([loop.id, loop.updatedAt, loop.rawText, loop.promptAnswer, loop.kind,
      loop.status, loop.wakeAt, loop.details, loop.continuity?.events?.[0]?.id, loop.continuity?.backup]);
  }
  const snapshot = loop => ({ id:loop.id, version:version(loop) });
  function parseLocal(value) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
    const d = new Date(value);
    return Number.isFinite(+d) && localTime(d) === value ? d.toISOString() : null;
  }
  const localTime = d => new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0,16);
  const canPlan = l => l && ['active','waiting'].includes(l.status) && !l.details?.repeat &&
    l.kind !== 'schedule' && l.kind !== 'let_go';
  const readable = iso => new Date(iso).toLocaleString(undefined, {
    month:'short',day:'numeric',hour:'numeric',minute:'2-digit'
  });
  function create(h) {
    const {esc, getLoop, actSheet, actField, actLoopBox, kindMeta} = h;
    const current = () => h.view.overlay;
    const local = loop => loop.continuity || {events:[]};
    const isStale = ref => !ref || version(getLoop(ref.id)) !== ref.version;
    const entry = (label, text) => ({id:h.uid('evt'), at:new Date().toISOString(), label, text:text || ''});
    function append(loop, patch, events, backup = local(loop).backup) {
      const previous = local(loop).events || [];
      patch.continuityBase = previous[0]?.id || null;
      patch.continuityReviewed = h.review(loop);
      const top = Math.max(Date.now(), (Date.parse(previous[0]?.at) || 0) + events.length);
      events.forEach((event, i) => { event.at = new Date(top - i).toISOString(); });
      patch.continuity = h.clean({events:[...events, ...previous], backup});
    }
    // Only explicit changes belong here. Automatic wakes, sync and reordering
    // must not cause new journal writes. Keep the original Ask as evidence.
    function record(loop, patch) {
      if (patch.continuity) return;
      const d = loop.details || {};
      const changes = [];
      let backup = local(loop).backup;
      if (patch.kind && patch.kind !== loop.kind) {
        const previous = kindMeta[loop.kind]?.label || 'Inbox';
        changes.push(entry(previous + ' → ' + kindMeta[patch.kind].label, d.sentText || loop.promptAnswer));
        if (loop.kind === 'ask') {
          const details = {...(patch.details || d)};
          delete details.sentText; delete details.sentAt; delete details.nudges;
          patch.details = details;
        }
        if (patch.kind === 'schedule' || patch.kind === 'let_go') backup = null;
      } else if (loop.kind === 'ask' && d.sentAt && patch.details && !patch.details.sentAt) {
        changes.push(entry('Previous request', d.sentText || loop.promptAnswer));
      } else if (loop.kind === 'ask' && patch.details?.sentAt && !d.sentAt) {
        changes.push(entry('Asked', patch.details.sentText || loop.promptAnswer || loop.rawText));
      } else if (loop.kind === 'ask' && patch.details?.nudges > (d.nudges || 0)) {
        changes.push(entry('Followed up', ''));
      } else if (loop.kind === 'do' && patch.promptAnswer && patch.promptAnswer !== loop.promptAnswer) {
        changes.push(entry('Next step', patch.promptAnswer));
      }
      if (patch.status === 'released' && loop.status !== 'released') {
        changes.unshift(entry(patch.details?.outcome === 'let_go' ? 'Let go' : 'Closed', patch.details?.decision));
        backup = null;
      } else if (loop.status === 'released' && patch.status === 'active') changes.unshift(entry('Reopened', ''));
      if (changes.length) append(loop,patch,changes,backup);
    }
    const button = (action,label,sub='',primary=false) => h.actBtn({action:'ct-'+action,label,sub,primary,loopId:''});
    const link = (action,label,id='') => `<button class="act-link ct-link" type="button" data-action="ct-${action}" data-loop-id="${esc(id)}">${esc(label)}</button>`;
    const menuButton = (a,l,id) => `<button class="menu-item" type="button" data-action="ct-${a}" data-loop-id="${esc(id)}">${a === 'history' ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></svg>' : h.glyph(a === 'note' ? 'plus' : 'arrow')}${esc(l)}</button>`;
    // Smart Sort operates on the titles visible at the time of the click.
    // Never queue a classification request or send IDs, notes or history.
    let sorting = null, sortFeedback = null;
    const untyped = loop => loop.status === 'inbox' && !loop.kind && !!loop.rawText.trim();
    // A sync echo may replace the local timestamp with the server's time.
    // Compare content and history so that alone cannot invalidate Undo.
    const sortVersion = loop => loop && JSON.stringify([h.review(loop), local(loop).events?.[0]?.id, local(loop).backup]);
    const sortSnapshot = loop => ({id:loop.id, version:sortVersion(loop)});
    const untouched = ref => sortVersion(getLoop(ref.id)) === ref.version && h.view.inlineEditId !== ref.id &&
      current()?.loopId !== ref.id && current()?.target?.id !== ref.id;
    function sortButton(rows) {
      const count = sorting?.total ?? rows.filter(untyped).length;
      if (!count && !sorting) return '';
      const label = sorting?.waiting ? 'Paused' : sorting ? 'Sorting…' : 'Smart Sort';
      return `<div class="ct-sort">
        <button type="button" data-action="ct-classify"
          aria-label="${label}, ${count} ${count === 1 ? 'loop' : 'loops'}"
          ${sorting ? 'disabled aria-busy="true"' : ''} ${sorting?.waiting ? 'data-paused' : ''}>
          <svg class="ct-sort-mark" viewBox="0 0 36 32" aria-hidden="true" focusable="false">
            <defs>
              <linearGradient id="sort-mint" x2="0" y2="1"><stop stop-color="#ceffe7"/><stop offset=".5" stop-color="#80f1c6"/><stop offset="1" stop-color="#38b899"/></linearGradient>
              <linearGradient id="sort-lilac" x2="0" y2="1"><stop stop-color="#f1e6ff"/><stop offset=".5" stop-color="#cdb1ff"/><stop offset="1" stop-color="#9c79e7"/></linearGradient>
              <linearGradient id="sort-pink" x2="0" y2="1"><stop stop-color="#ffd3e2"/><stop offset=".5" stop-color="#ff91b5"/><stop offset="1" stop-color="#e95b8a"/></linearGradient>
              <linearGradient id="sort-gold" x1=".25" y1="0" x2=".6" y2="1"><stop stop-color="#fff8b3"/><stop offset=".5" stop-color="#ffda64"/><stop offset="1" stop-color="#ff9f30"/></linearGradient>
            </defs>
            <rect x="2" y="5" width="16" height="6" rx="3" fill="url(#sort-mint)"/>
            <rect x="2" y="14" width="24" height="6" rx="3" fill="url(#sort-lilac)"/>
            <rect x="2" y="23" width="11" height="6" rx="3" fill="url(#sort-pink)"/>
            <path d="M26 1q1-2 2 0 1 5 6 6 2 1 0 2-5 1-6 6-1 2-2 0-1-5-6-6-2-1 0-2 5-1 6-6" fill="url(#sort-gold)"/>
          </svg>
          <span class="ct-sort-label">${label}</span>
          <span class="ct-sort-count" aria-hidden="true">${count}</span>
        </button>
        ${sorting?.waiting ? '<span id="ct-sort-info" role="status">Sorting will resume in a minute.</span>' : ''}
      </div>`;
    }
    function cancelSort() {
      sorting?.controller.abort();
      sorting = null;
      sortFeedback = null;
    }
    function showSortFeedback() {
      if (!sortFeedback || current() || h.view.activeTab !== 'inbox') return;
      const {message, options} = sortFeedback;
      sortFeedback = null;
      h.toast(message, options);
    }
    async function waitForQuota(run) {
      run.waiting = true;
      if (h.view.activeTab === 'inbox') h.renderMain();
      const {signal} = run.controller;
      await new Promise(resolve => {
        const timer = setTimeout(finish, 60000);
        function finish() {
          clearTimeout(timer);
          signal.removeEventListener('abort', finish);
          resolve();
        }
        signal.addEventListener('abort', finish, {once:true});
      });
      run.waiting = false;
      if (!signal.aborted && h.view.activeTab === 'inbox') h.renderMain();
    }
    function saveKinds(results) {
      const changes = [];
      const label = k => (kindMeta[k] || kindMeta.inbox).label;
      for (const ref of results.filter(untouched)) {
        const loop = getLoop(ref.id);
        const patch = {kind:ref.kind};
        // Use the same revision guard for assignment and Undo. Neither
        // changes the loop's destination, reminders, original request or backup.
        append(loop, patch, [entry(label(loop.kind) + ' → ' + label(ref.kind))]);
        changes.push({id:loop.id, patch});
      }
      if (changes.length) h.saveKinds(changes);
      return changes.map(({id}) => sortSnapshot(getLoop(id)));
    }
    async function sortInbox() {
      const account = h.account();
      if (!account || sorting || current() || h.view.activeTab !== 'inbox') return;
      if (!navigator.onLine) return h.toast('Connect to the internet to use Smart Sort.');
      if (h.view.inlineEditId) return h.toast('Save or cancel your edit first.');
      const items = h.loops().filter(untyped).map(sortSnapshot);
      if (!items.length) return;
      const run = sorting = {controller:new AbortController(), waiting:false, total:items.length};
      const {signal} = run.controller;
      const results = [];
      let error = '', legacy = false, retriedAt = -1;
      h.renderMain();
      try {
        for (let i = 0; i < items.length;) {
          if (signal.aborted || account !== h.account()) return;
          if (!navigator.onLine) throw Error();
          const size = legacy ? 1 : 8;
          const group = items.slice(i, i + size).filter(untouched);
          if (!group.length) { i += size; continue; }
          const titles = group.map(ref => getLoop(ref.id).rawText.trim());
          let kinds;
          try {
            const body = legacy ? {reviewed:true, text:titles[0], candidates:[]} : {reviewed:true, titles};
            const reply = await h.request(body, signal);
            kinds = legacy ? [reply.kind] : reply.kinds;
          } catch (e) {
            // The previous function rejects batches before contacting the model.
            if (signal.aborted || account !== h.account()) return;
            if (!legacy && i === 0 && e?.status === 400) { legacy = true; continue; }
            // A large Inbox can exceed the per-minute quota. Retry a blocked
            // batch once, checking the account and each loop again first.
            if (i > 0 && e?.status === 429 && retriedAt !== i) {
              retriedAt = i;
              await waitForQuota(run);
              continue;
            }
            throw e;
          }
          if (!Array.isArray(kinds) || kinds.length !== group.length ||
              !kinds.every(k => k === null || h.validKinds.has(k))) throw Error();
          group.forEach((ref, j) => {
            if (kinds[j]) results.push({...ref, kind:kinds[j]});
          });
          i += size;
        }
      } catch (e) {
        error = e?.status === 429 ? 'Try again in a minute.' :
          e?.status === 401 ? 'Sign in again to use Smart Sort.' : 'Smart Sort is unavailable. Try again later.';
      } finally {
        if (sorting === run) sorting = null;
      }
      if (signal.aborted || account !== h.account()) return;
      const saved = saveKinds(results);
      if (h.view.activeTab === 'inbox') h.renderMain();
      if (!saved.length) {
        if (!current() && h.view.activeTab === 'inbox') {
          h.toast(error || (items.some(untouched) ? 'No clear kind found. Choose one with Shape it.' : 'Inbox changed. Nothing was sorted.'));
        }
        return;
      }
      const rest = items.length - saved.length;
      const message = `Sorted ${saved.length} ${saved.length === 1 ? 'loop' : 'loops'}.` +
        (rest ? ` ${rest} unchanged.` : '') + (error ? ' ' + error : '');
      sortFeedback = {message, options:{tip:true, duration:8000, action:'Undo', onAction() {
        if (account !== h.account()) return;
        const undone = saveKinds(saved.map(ref => ({...ref, kind:null})));
        h.renderMain();
        h.toast(undone.length === saved.length ? 'Smart Sort undone.' : 'Kept later changes.');
      }}};
      showSortFeedback();
    }
    function settings() {
      const conflicts = h.conflicts();
      return conflicts.length ? `<section class="settings-section">
        <div class="settings-label">Changes on another device</div>
        <p class="settings-helper">Review these loops to resume syncing your changes.</p>
        ${conflicts.map(c=>menuButton('conflict',c.title,c.id)).join('')}</section>` : '';
    }
    function menu(loop) {
      return (loop.status === 'released' ? '' : menuButton('note','Add an update',loop.id)) +
        (canPlan(loop) ? menuButton('plan',local(loop).backup ? 'Edit backup plan' : 'Add backup plan',loop.id) : '') +
        menuButton('history','History',loop.id);
    }
    function badge(loop) {
      const backup = canPlan(loop) && local(loop).backup;
      const update = local(loop).events?.[0];
      const badge = (text, updateLabel = false) => `<button type="button" class="ct-badge" data-action="ct-history" data-loop-id="${esc(loop.id)}">${updateLabel ? '<span class="ct-update-label">Latest update</span>' : ''}${esc(text)}</button>`;
      const latest = update?.label === 'Update' ? badge(update.text, true) : '';
      const cutoff = backup?.cutoff;
      const prefix = cutoff && Date.parse(cutoff) <= Date.now() ? 'Backup expired' : 'Backup';
      return latest + (backup ? badge(prefix + (cutoff ? ' · ' + readable(cutoff) : '') + ' · ' + backup.text) : '');
    }
    function planBox(loop) {
      const backup = canPlan(loop) && local(loop).backup;
      if (!backup) return '';
      const expired = backup.cutoff && Date.parse(backup.cutoff) <= Date.now();
      return `<div class="ct-plan"><strong>${expired ? 'Backup expired' : 'Your backup plan'}</strong>
        <p dir="auto">${esc(backup.text)}${backup.cutoff ? ' · '+esc(readable(backup.cutoff)) : ''}</p>
        ${link(expired ? 'plan' : 'take',expired ? 'Review the plan' : 'Use this backup',loop.id)}</div>`;
    }
    function checkWake(loop, wakeAt) {
      const end = local(loop).backup?.cutoff;
      if (!end || !canPlan(loop) || (wakeAt && Date.parse(wakeAt) < Date.parse(end))) return true;
      h.toast('Choose a return time before the deadline or change the plan.');
      return false;
    }
    function replies(loop) {
      return planBox(loop) + `<div class="ct-links">${link('note','Record a reply',loop.id)}${link('plan',local(loop).backup ? 'Edit backup' : 'Add a backup',loop.id)}</div>`;
    }
    function panel(title,sub,body,eyebrow='Open Loops') {
      return actSheet({eyebrow,titleId:'ct-title',title,sub,step:'continuity',body:`<div class="ct-stack">${body}</div>`});
    }
    const field = (id,label,placeholder,value) => actField(id,label,
      `<textarea class="big-input ct-input" id="${id}" dir="auto" maxlength="500" rows="2" placeholder="${esc(placeholder)}">${esc(value)}</textarea>`);
    const timeField = (id,label,value) => actField(id,label,
      `<input class="ct-time" id="${id}" type="datetime-local" value="${esc(value)}">`);
    const back = label => link('back',label || 'Back');
    const changed = ov => ov.account !== h.account() || (ov.target && isStale(ov.target));
    function stale(ov) {
      if (ov.account!==h.account()) return panel('Account changed','Reopen the loop to continue.',link('back','Close'));
      const pieces = [ov.text,ov.next,ov.backup,ov.wake,ov.cutoff].filter(Boolean);
      const title=ov.target && getLoop(ov.target.id)?.rawText;
      return panel('This loop changed','Nothing was applied. Check the new version before continuing.',
        (pieces.length ? actLoopBox('Your draft',pieces.join(' · ')) : '') +
        (title && ov.page==='note' ? button('refresh','Review latest version',title) : '') + back('Go back'));
    }
    function render(ov) {
      if (changed(ov)) return stale(ov);
      if (ov.page==='conflict') return panel('Keep both versions?',ov.conflict.title,
        '<p class="ct-help">Save this device’s version as a separate Inbox loop and restore the version from your account. If the original was deleted elsewhere, only the copy will remain.</p>' +
        (ov.error ? `<p role="alert" class="ct-error">${esc(ov.error)}</p>` : '') +
        (ov.busy ? '<p class="ct-busy" role="status">Saving your copy…</p>' : button('resolve','Save a copy and restore','',true)) + back('Back to settings'));
      const loop = getLoop(ov.target.id);
      const plan = local(loop).backup;
      const original = actLoopBox(loop.rawText,loop.details?.sentText || loop.promptAnswer);
      const update = ov.text?.trim() ? `<div class="ct-quote" dir="auto">${esc(ov.text)}</div>` : '';
      if (ov.page==='history') {
        const row = event => `<li><div><b>${esc(event.label)}</b><time>${esc(readable(event.at))}</time></div><p dir="auto">${esc(event.text)}</p></li>`;
        return panel('Loop history',loop.rawText,planBox(loop) + (loop.status !== 'released' ? button('note','Add an update') : '') +
          `<ol class="ct-history">${(local(loop).events||[]).map(row).join('')}${row({at:loop.createdAt,label:'Created',text:''})}</ol>`);
      }
      if (ov.page==='note') {
        const reply = loop.kind==='ask' && loop.details?.sentAt;
        const who = reply && h.askOf?.(loop).who;
        return panel(reply ? (who ? `What did ${who} say?` : 'What was the reply?') : 'What changed?', '',
          original + field('ct-text',reply ? 'Reply' : 'Update','',ov.text) +
          button('save-note',reply ? 'Save reply and keep open' : 'Save update','',true) +
          (reply ? button('fulfill','Save reply and close','') : '') +
          (canPlan(loop) ? button('plan','Park until…') + button('next','Add next step') : '') + back());
      }
      const clears = loop.wakeAt
        ? (plan ? 'Removes the reminder and backup plan.' : 'Removes the reminder.')
        : (plan ? 'Removes the backup plan.' : '');
      if (ov.page==='next') return panel(loop.rawText,'',update +
        field('ct-next','Next step','',ov.next) +
        button('do','Save next step',clears,true)+back());
      if (ov.page==='take') return panel('Use your backup?',loop.rawText,update+actLoopBox(plan.text,
        plan.cutoff ? 'Deadline · '+readable(plan.cutoff) : '') +
        button('do','Use as next step',[clears,update ? 'Saves your update.' : ''].filter(Boolean).join(' '),true)+back());
      if (ov.page==='plan') return panel('Park loop',loop.rawText,update+
        timeField('ct-wake','Return to Active',ov.wake) +
        `<details class="ct-backup-fields"${ov.showBackup || ov.backup || ov.cutoff ? ' open' : ''}><summary>Backup plan</summary>` +
        field('ct-backup','Action','',ov.backup) +
        timeField('ct-cutoff','Deadline (optional)',ov.cutoff) + '</details>' +
        button('park',update ? 'Save update and park' : 'Save and park','',true) +
        (plan && !update ? button('remove','Remove backup') : '') + back());
      return original;
    }
    function show(ov) {
      h.view.overlay = ov;
      h.renderOverlay();
    }
    function base(page,original) {
      return {type:'continuity',page,account:h.account(),original};
    }
    function commit(loop,patch,events,backup) {
      append(loop,patch,events,backup);
      h.commit(loop,patch);
    }
    function readInput(el) {
      const ov=current();
      if (ov?.type!=='continuity') return;
      if (['ct-wake','ct-backup','ct-cutoff','ct-next','ct-text'].includes(el.id)) ov[el.id.slice(3)] = el.value;
    }
    function backToDraft(ov) {
      if (ov.account===h.account() && ov.original) show(ov.original);
      else h.close();
    }
    async function handle(action,el) {
      const ov=current();
      const a=action.slice(3);
      if (a==='back' && ov?.type==='continuity') {backToDraft(ov);return;}
      if (a==='classify') return sortInbox();
      if (a==='conflict' && ov?.type==='settings') {
        const conflict=h.conflicts().find(c=>c.id===el.dataset.loopId);
        if (conflict) show({...base('conflict',ov),conflict});
        else h.renderOverlay();
        return;
      }
      if (a==='refresh' && ov?.page==='note' && ov.account===h.account()) {
        const latest=getLoop(ov.target.id);
        if (latest && latest.status!=='released') show({...ov,target:snapshot(latest)});
        else h.toast('This loop is no longer open.');
        return;
      }
      if (ov?.type==='continuity' && changed(ov)) {show(ov);return;}
      if (a==='resolve' && ov?.page==='conflict' && !ov.busy) {
        ov.busy=true;show(ov);
        let outcome;
        try { outcome = await h.resolve(ov.conflict.id,ov.conflict.token); } catch {}
        if (current()!==ov || ov.account!==h.account()) return;
        ov.busy=false;
        if (outcome?.ok) {backToDraft(ov);h.toast('Local version saved in Inbox.');return;}
        ov.error=outcome?.reason==='offline' ? 'Connect to the internet to restore your loop.' :
          outcome?.reason==='storage' ? 'Free up space on this device, then try again.' :
          'Go back to settings and review the latest changes.';
        show(ov);return;
      }
      const id=el.dataset.loopId || ov?.target?.id;
      const loop=getLoop(id);
      if (!loop || (loop.status==='released' && a!=='history')) return;
      if (['history','note','plan','next','take'].includes(a)) {
        if (!['history','note'].includes(a) && !canPlan(loop)) return;
        const plan=local(loop).backup;
        if (a==='take' && !plan) return;
        const keepText=ov?.type==='continuity' && ov.target?.id===id && ov.page==='note';
        const state={...base(a,ov),showBackup:a==='plan' && !!el.dataset.loopId,target:snapshot(loop),text:keepText ? ov.text.trim() : '',next:'',backup:plan?.text||'',
          cutoff:plan?.cutoff ? localTime(new Date(plan.cutoff)) : '',
          wake:Date.parse(loop.wakeAt)>Date.now() ? localTime(new Date(loop.wakeAt)) : ''};
        if (a==='plan' && ov?.type==='primary-action' && ov.step==='sent' && !ov.waitOnly) {
          state.sent={...loop.details,sentAt:loop.details?.sentAt || new Date().toISOString()};
          if(ov.nudge) state.sent.nudges=(state.sent.nudges||0)+1;
          else if (ov.sentText) state.sent.sentText=ov.sentText;
        }
        show(state);return;
      }
      if (ov?.type!=='continuity' || ov.target?.id!==id) return;
      const events=ov.text?.trim() ? [entry('Update',ov.text.trim())] : [];
      if (a==='fulfill' && ov.page==='note' && loop.kind==='ask' && loop.details?.sentAt) {
        if (!events.length) {h.toast('Add the reply first.');return;}
        events.unshift(entry('Closed',''));
        commit(loop,{status:'released',completedAt:new Date().toISOString(),wakeAt:null,
          details:{...loop.details,outcome:'done'}},events,null);
        return;
      }
      if (a==='save-note') {
        if (!events.length) {h.toast('Write an update first.');return;}
        commit(loop,{},events);return;
      }
      if (!canPlan(loop)) return;
      if (a==='remove') {commit(loop,{},[entry('Backup removed',local(loop).backup?.text)],null);return;}
      if (a==='park') {
        const wakeAt=parseLocal(ov.wake);
        const cutoff=parseLocal(ov.cutoff);
        const text=ov.backup.trim();
        if (!wakeAt || Date.parse(wakeAt)<=Date.now()) {h.toast('Choose a time in the future.');return;}
        if (ov.cutoff && (!cutoff || !text)) {h.toast('Add a backup plan or clear the deadline.');return;}
        if (cutoff && cutoff<=wakeAt) {h.toast('Choose a return time before the deadline.');return;}
        const patch={status:'waiting',wakeAt};
        if (ov.sent) {
          patch.details=ov.sent;
          events.push(entry(ov.sent.nudges> (loop.details?.nudges||0) ? 'Followed up' : 'Asked',ov.sent.sentText || loop.promptAnswer));
        }
        events.unshift(entry('Check back · '+readable(wakeAt),text ? text+(cutoff?' · Before '+readable(cutoff):'') : ''));
        commit(loop,patch,events,text ? {text,cutoff} : null);return;
      }
      if (a==='do') {
        const backup=local(loop).backup;
        if(ov.page==='take' && backup?.cutoff && Date.parse(backup.cutoff)<=Date.now()) {h.toast('This backup has expired. Review it first.');return;}
        const next=ov.page==='take' ? backup?.text : ov.next.trim();
        if (!next) {h.toast('Name your next step.');return;}
        const details={...loop.details};
        if (loop.kind==='ask') {
          events.push(entry('Previous request',details.sentText || loop.promptAnswer || loop.rawText));
          delete details.sentAt; delete details.sentText; delete details.nudges;
        }
        events.unshift(entry(ov.page==='take'?'Switched to backup':'Next step',next));
        commit(loop,{kind:'do',status:'active',wakeAt:null,completedAt:null,promptAnswer:next,details},events,null);
      }
    }
    return {sortButton,cancelSort,showSortFeedback,menu,badge,replies,link,record,render,handle,readInput,backToDraft,checkWake,settings};
  }
  globalThis.OLContinuity={create,parseLocal,version};
})();
