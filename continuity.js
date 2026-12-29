// Optional suggestions and confirmed events. Shared by the PWA and the Vite build.
// This module never stores a Jev response, and doesn't own an offline queue.
(() => {
  'use strict';
  const kinds = ['do', 'ask', 'decide', 'schedule', 'let_go'];
  const outcomes = {
    waiting: 'A reply, still waiting',
    fulfilled: 'The request looks fulfilled',
    declined: 'They can’t do it',
    partial: 'Some progress, more to go',
    unclear: 'A possible update',
  };
  const owners = { me: 'Your move', other: 'Waiting on someone else', unknown: '' };
  const filler = new Set('the and that this have has are was for you they says will from with that tomorrow today said need about kal hai kar ki ka ko'.split(' '));
  const words = value => new Set((value.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])
    .filter(w => w.length > 1 && !filler.has(w)));
  function pickCandidates(loops, text) {
    const terms = words(text);
    // Local retrieval only. Unrelated notes never get added to fill the quota.
    return loops.filter(l => l.status === 'active' || l.status === 'waiting').map(l => {
      const vocabulary = words([l.rawText, l.promptAnswer, l.details?.sentText].join(' '));
      let score = 0;
      for (const term of terms) if (vocabulary.has(term)) score += Math.min(term.length, 8);
      return { loop: l, score };
    }).filter(hit => hit.score).sort((a,b) => b.score - a.score).slice(0,5).map(hit => hit.loop);
  }
  function version(loop) {
    return loop && JSON.stringify([loop.id, loop.updatedAt, loop.rawText, loop.promptAnswer, loop.kind,
      loop.status, loop.wakeAt, loop.details, loop.continuity?.events?.[0]?.id, loop.continuity?.backup]);
  }
  function snapshot(loop) {
    return { id:loop.id, version:version(loop), include:true,
      fields:{ title:loop.rawText, note:loop.promptAnswer || '', kind:loop.kind || '', sent:loop.details?.sentText || '' } };
  }
  function validResult(result, size) {
    return !!result && (result.kind === null || kinds.includes(result.kind)) &&
      (result.match === null || (Number.isInteger(result.match) && result.match >= 0 && result.match < size)) &&
      Object.hasOwn(outcomes, result.progress) && Object.hasOwn(owners, result.owner);
  }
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
    const preference = () => h.key('open_loops_hide_jev');
    function visible() {
      try { return !!preference() && localStorage.getItem(preference()) !== '1'; } catch { return true; }
    }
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
    const menuButton = (a,l,id) => `<button class="menu-item" type="button" data-action="ct-${a}" data-loop-id="${esc(id)}">${h.glyph('arrow')}${esc(l)}</button>`;
    const reviewButton = () => visible() ? `<button type="button" class="ct-ask" data-action="ct-review">${h.glyph('decide')}Review with Jev</button>` : '';
    function settings() {
      const active = visible();
      const conflicts = h.conflicts();
      return `<section class="settings-section">
        <div class="settings-label">Jev reviews</div>
        <p class="settings-helper">Show Review with Jev in Capture, Shape and updates on this device.</p>
        <div class="seg-row" role="group" aria-label="Show Jev reviews">
        ${['Show','Hide'].map((label,i)=>`<button type="button" data-action="ct-visibility" data-hide="${i}" aria-pressed="${active===!i}" class="${active===!i?'active':''}">${label}</button>`).join('')}
        </div>
        ${active ? link('sample','Try a sample review') : ''}
      </section>` + (conflicts.length ? `<section class="settings-section">
        <div class="settings-label">Changes on another device</div>
        <p class="settings-helper">Review these loops to resume syncing your changes.</p>
        ${conflicts.map(c=>menuButton('conflict',c.title,c.id)).join('')}</section>` : '');
    }
    function menu(loop) {
      return (loop.status === 'released' ? '' : menuButton('note','Add an update',loop.id)) +
        (canPlan(loop) ? menuButton('plan',local(loop).backup ? 'Edit backup plan' : 'Set a backup plan',loop.id) : '') +
        menuButton('history','Loop history',loop.id);
    }
    function badge(loop) {
      const backup = canPlan(loop) && local(loop).backup;
      const update = local(loop).events?.[0];
      if (!backup && update?.label !== 'Update') return '';
      return `<button type="button" class="ct-badge" data-action="ct-history" data-loop-id="${esc(loop.id)}">${esc(backup
        ? 'Backup' + (backup.cutoff ? ' · ' + readable(backup.cutoff) : '') + ' · ' + backup.text
        : 'Update · ' + update.text)}</button>`;
    }
    function planBox(loop, replyTime) {
      const backup = canPlan(loop) && local(loop).backup;
      if (!backup) return '';
      const expired = backup.cutoff && Date.parse(backup.cutoff) <= Date.now();
      const late = !expired && backup.cutoff && replyTime?.date >= new Date(backup.cutoff);
      return `<div class="ct-plan"><strong>${expired ? 'Cutoff passed' : late ? 'Your backup may expire first' : 'Your backup plan'}</strong>
        <p dir="auto">${esc(backup.text)}${backup.cutoff ? ' · '+esc(readable(backup.cutoff)) : ''}</p>
        ${late ? `<p class="ct-explain">If “${esc(replyTime.text)}” is the reply time, check in before the cutoff.</p>` : ''}
        ${link(expired ? 'plan' : 'take',expired ? 'Review the plan' : 'Use this backup',loop.id)}</div>`;
    }
    function checkWake(loop, wakeAt) {
      const end = local(loop).backup?.cutoff;
      if (!end || !canPlan(loop) || (wakeAt && Date.parse(wakeAt) < Date.parse(end))) return true;
      h.toast('Check back before the backup expires or edit the backup plan.');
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
    const isStale = ref => !ref || version(getLoop(ref.id)) !== ref.version;
    const changed = ov => ov.account !== h.account() || (ov.target && isStale(ov.target)) ||
      (ov.source && isStale(ov.source)) || ov.checked?.some(isStale);
    function stale(ov) {
      if (ov.account!==h.account()) return panel('Account changed','Open a new review.',link('back','Close'));
      const pieces = [ov.text,ov.next,ov.backup,ov.wake,ov.cutoff].filter(Boolean);
      const title=ov.target && getLoop(ov.target.id)?.rawText;
      return panel('This loop changed','Nothing was applied. Check the new version before continuing.',
        (pieces.length ? actLoopBox('Your draft',pieces.join(' · ')) : '') +
        (title && ov.page==='note' ? button('refresh','Review latest version',title) : '') + back('Go back'));
    }
    function review(ov) {
      const choices = ov.candidates.map(({fields:f,include},i) =>
        `<label class="ct-choice"><input type="checkbox" data-ct-index="${i}" ${include ? 'checked' : ''}>
        <span><strong dir="auto">${esc(f.title)}</strong><small>${esc([kindMeta[f.kind]?.label, f.note, f.sent].filter(Boolean).join(' · '))}</small></span></label>`).join('');
      return panel(ov.sample?'Try a sample review':'Review with Jev', ov.sample ?
        'This sends one made-up example to TypeSafe AI using the project’s credits. Your own loops stay private.' :
        'TypeSafe AI will review this text and any checked loops.',
        actLoopBox(ov.text,'') +
        (choices ? `<fieldset class="ct-choices"><legend>Compare with open loops</legend>${choices}</fieldset>` : '') +
        (ov.error ? `<div role="alert" class="ct-error">${esc(ov.error)}</div>` : '') +
        (ov.busy ? '<p class="ct-busy" role="status">Checking with Jev…</p>' : button('send','Send to Jev','',true)) +
        back(ov.busy ? 'Cancel and go back' : ov.error ? 'Back to my draft' : 'Back without sending'), 'Review');
    }
    function suggestion(ov) {
      const {result:r,text} = ov;
      const owner = owners[r.owner];
      if (ov.sample) return panel('Jev responded', 'No changes were made.', actLoopBox(text,
        r.match===0 ? outcomes[r.progress] : r.kind ? kindMeta[r.kind].label : 'No clear match') + back('Back to settings'),'Sample review');
      if (ov.target) {
        const loop = getLoop(ov.target.id);
        return panel(outcomes[r.progress], [owner,'Review this possible match'].filter(Boolean).join(' · '),
          actLoopBox(loop.rawText,loop.details?.sentText || loop.promptAnswer) +
          `<div class="ct-quote" dir="auto">${esc(text)}</div>` + planBox(loop,ov.replyTime) +
          button('save-note','Add update to this loop','Keep its current status and reminders',true) +
          (canPlan(loop) ? button('next','Add update and set my next step','Continue this loop as a Do') +
            button('plan','Add update and check back later','Choose a time and an optional backup') : '') +
          back('Keep the original draft'), 'Jev suggestion');
      }
      if (r.kind && ov.original.type !== 'continuity') {
        const k=kindMeta[r.kind];
        return panel('Suggested kind · ' + k.label,owner,
          actLoopBox(text,k.question) + button('kind','Use '+k.label,'Review before saving',true) + back('Choose myself'),'Jev suggestion');
      }
      const narrow = ov.candidates.length && ov.checked.length !== 1;
      return panel('No clear match', narrow ? 'Try selecting just the loop this update belongs to.' :
        'Keep your draft or choose what to do yourself.', actLoopBox(text,'') +
        (narrow ? button('refine','Change selection') : '') + back('Back to my draft'),'Jev suggestion');
    }
    function render(ov) {
      if (changed(ov)) return stale(ov);
      if (ov.page==='conflict') return panel('Keep both versions?',ov.conflict.title,
        '<p class="ct-help">Save this device’s version as a separate Inbox loop and restore the version from your account. If the original was deleted elsewhere, only the copy will remain.</p>' +
        (ov.error ? `<p role="alert" class="ct-error">${esc(ov.error)}</p>` : '') +
        (ov.busy ? '<p class="ct-busy" role="status">Saving your copy…</p>' : button('resolve','Save a copy and restore','',true)) + back('Back to settings'));
      if (ov.page==='review') return review(ov);
      if (ov.page==='result') return suggestion(ov);
      const loop = getLoop(ov.target.id);
      const plan = local(loop).backup;
      const original = actLoopBox(loop.rawText,loop.details?.sentText || loop.promptAnswer);
      const update = ov.text?.trim() ? `<div class="ct-quote" dir="auto">${esc(ov.text)}</div>` : '';
      if (ov.page==='history') {
        const row = event => `<li><div><b>${esc(event.label)}</b><time>${esc(readable(event.at))}</time></div><p dir="auto">${esc(event.text)}</p></li>`;
        return panel('Loop history',loop.rawText,planBox(loop) + (loop.status !== 'released' ? button('note','Add an update') : '') +
          `<ol class="ct-history">${(local(loop).events||[]).map(row).join('')}${row({at:loop.createdAt,label:'Created',text:''})}</ol>`);
      }
      if (ov.page==='note') return panel('What changed?',loop.rawText,
        field('ct-text','Update','Paste a reply or write what happened',ov.text) + reviewButton() +
        button('save-note','Save update','Keep the loop open',true) + (canPlan(loop) ?
          button('next','Set my next step')+button('plan','Check back later') : '') + back());
      if (ov.page==='next') return panel('What’s your next move?',loop.rawText,update +
        field('ct-next','Next step','e.g. Send the pickup location',ov.next) +
        button('do','Continue as a Do','Keep this loop and its history. Clear its check-in and backup.',true)+back());
      if (ov.page==='take') return panel('Use your backup?',loop.rawText,update+actLoopBox(plan.text,
        plan.cutoff ? 'Cutoff · '+readable(plan.cutoff) : '') +
        button('do','Make this my next step','Continue as a Do and clear the check-in.' + (update ? ' Save this update too.' : ''),true)+back());
      if (ov.page==='plan') return panel('When should this come back?',loop.rawText,update+
        timeField('ct-wake','Check back at',ov.wake) +
        field('ct-backup','If it’s still unresolved, I’ll… (optional)','e.g. Call Metro Vans',ov.backup) +
        timeField('ct-cutoff','When does that option expire? (optional)',ov.cutoff) +
        '<p class="ct-help">The check-in brings this loop back. The cutoff marks when the backup expires.</p>' +
        button('park',update ? 'Save update and park' : 'Save and park','',true) +
        (plan && !update ? button('remove','Remove backup only','Keep the current check-in') : '') + back());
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
      if (el.dataset.ctIndex !== undefined && ov.candidates?.[el.dataset.ctIndex]) ov.candidates[el.dataset.ctIndex].include = el.checked;
    }
    async function send(ov) {
      if (ov.busy || !visible()) return;
      if (!navigator.onLine) {ov.error='You’re offline. Go back to keep working.';show(ov);return;}
      ov.checked = ov.sample ? [] : ov.candidates.filter(c=>c.include);
      if (changed(ov)) {show(ov);return;}
      ov.busy=true;ov.error='';
      const controller = new AbortController();
      ov.controller=controller;
      const timer=setTimeout(()=>controller.abort(),12500);
      show(ov);
      try {
        const selected=ov.sample ? ov.candidates.filter(c=>c.include) : ov.checked;
        const result=await h.request({reviewed:true,text:ov.text,candidates:selected.map(c=>c.fields)},controller.signal);
        if (current()!==ov || changed(ov)) return;
        if (!validResult(result,selected.length)) throw Error();
        const target=result.match === null ? null : ov.checked[result.match];
        const replyTime = target && ['waiting','partial'].includes(result.progress) ? h.parseWhen(ov.text) : null;
        show({...ov,page:'result',result,target,replyTime,busy:false,controller:null});
      } catch (error) {
        if (current()!==ov) return;
        ov.error=error?.status===429 ? 'Too many reviews. Try again in a minute or continue manually.' :
          error?.status===401 ? 'Sign in again to review. Your draft is still here.' :
          'Jev is unavailable. Your draft is still here. Try again or continue manually.';
      } finally {
        clearTimeout(timer);ov.busy=false;ov.controller=null;
        if (current()===ov) show(ov);
      }
    }
    function backToDraft(ov) {
      ov.controller?.abort();
      if (ov.account===h.account() && ov.original) show(ov.original);
      else h.close();
    }
    async function handle(action,el) {
      const ov=current();
      const a=action.slice(3);
      if (a==='back' && ov?.type==='continuity') {backToDraft(ov);return;}
      if (a==='visibility' && ov?.type==='settings') {
        try { localStorage.setItem(preference(),el.dataset.hide); } catch { h.toast('This device couldn’t save your choice.'); }
        h.renderOverlay();
        return;
      }
      if (a==='sample' && ov?.type==='settings' && visible()) {
        show({...base('review',ov),sample:true,text:'Bilal says he can confirm tomorrow',
          candidates:[{include:true,fields:{title:'Saturday’s airport ride',note:'Bilal',kind:'ask',sent:'Can you confirm six seats on Saturday?'}}]});
        return;
      }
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
      if (a==='review') {
        if (!visible()) return;
        if (!ov || !['capture','define-raw','continuity'].includes(ov.type)) return;
        const text=(ov.type==='continuity' ? ov.text : ov.rawText || '').trim();
        if (!text) {h.toast('Write something first.');return;}
        const source=ov.type==='define-raw' ? getLoop(ov.loopId) : null;
        const candidates=ov.type==='continuity' ? [{...ov.target,include:true}] : source ? [] : pickCandidates(h.loops(),text).map(snapshot);
        show({...base('review',ov),text,candidates,source:source && snapshot(source)});
        return;
      }
      if (a==='send' && ov?.page==='review') return send(ov);
      if (a==='refine' && ov?.page==='result' && !ov.sample) {
        show({...ov,page:'review',target:null,result:null,checked:[],error:''});
        return;
      }
      if (a==='kind' && ov?.page==='result' && ov.result.kind) {
        const previous=ov.original;
        if (previous.type==='define-raw') {
          show({...previous,kind:ov.result.kind,step:ov.result.kind==='let_go' ? 3 : 2});
        } else show({...previous,kind:ov.result.kind});
        return;
      }
      const id=el.dataset.loopId || ov?.target?.id;
      const loop=getLoop(id);
      if (!loop || (loop.status==='released' && a!=='history')) return;
      if (['history','note','plan','next','take'].includes(a)) {
        if (!['history','note'].includes(a) && !canPlan(loop)) return;
        const plan=local(loop).backup;
        if (a==='take' && !plan) return;
        const keepText=ov?.type==='continuity' && ov.target?.id===id && ['note','result'].includes(ov.page);
        const state={...base(a,ov),target:snapshot(loop),text:keepText ? ov.text.trim() : '',next:'',backup:plan?.text||'',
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
        if (!wakeAt || Date.parse(wakeAt)<=Date.now()) {h.toast('Pick a future check-in time.');return;}
        if (ov.cutoff && (!cutoff || !text)) {h.toast('Add a backup and a valid cutoff, or clear the cutoff.');return;}
        if (cutoff && cutoff<=wakeAt) {h.toast('Check back before your backup expires.');return;}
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
    return {reviewButton,menu,badge,replies,link,record,render,handle,readInput,backToDraft,checkWake,settings};
  }
  globalThis.OLContinuity={create,pickCandidates,parseLocal,validResult,version};
})();
