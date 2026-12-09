import { useState, useEffect, type FormEvent } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { medApi } from '../../api/medications';
import type { Medication, MedicationInput, Intake, Status, Summary } from '../../types/medications';
import { Button } from '../../components/Button';
import { Modal } from '../../components/Modal';
import { Spinner } from '../../components/Spinner';
import { ErrorBanner } from '../../components/ErrorBanner';
import styles from './index.module.css';
const dateKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const localNow = () => { const d = new Date(); return `${dateKey(d)}T${d.toTimeString().slice(0, 8)}`; };
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return dateKey(d); };
const formatDate = (s: string) => new Date(s + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
const rate = (s: Summary) => s.rate === null ? '—' : `${s.rate}%`;
const tabs = ['Сегодня', 'Мои препараты', 'История', 'Аналитика'] as const;
type Tab = typeof tabs[number];
const labels = { pending: 'Ожидается', taken: 'Принято', missed: 'Пропущено', unmarked: 'Нет отметки' };
function IntakeRow({ item, now, save, busy }: {
    item: Intake;
    now: string;
    save: (id: number, s: Status) => void;
    busy: boolean;
}) {
    const status = item.status === 'pending' && item.scheduled_at <= now ? 'unmarked' : item.status;
    return <div className={styles.intake}><div className={styles.clock}>{item.scheduled_at.slice(11, 16)}</div><div className={styles.medIcon}>✚</div><div className={styles.medInfo}><strong>{item.name}</strong><small>{item.dosage}{item.taken_at ? ` · Отметка ${item.taken_at.slice(11, 16)}` : ''}</small></div><span className={`${styles.tag} ${styles[status]}`}>{labels[status]}</span><div className={styles.actions}>{item.status !== 'taken' && <Button size="sm" disabled={busy || item.scheduled_at.slice(0, 10) > now.slice(0, 10)} onClick={() => save(item.id, 'taken')}>Принято</Button>}{item.status === 'pending' && item.scheduled_at <= now && <Button size="sm" variant="secondary" disabled={busy} onClick={() => save(item.id, 'missed')}>Пропуск</Button>}{item.status !== 'pending' && <Button size="sm" variant="ghost" disabled={busy} onClick={() => save(item.id, 'pending')}>Сбросить</Button>}</div></div>;
}
function Stat({ label, value, detail }: {
    label: string;
    value: string | number;
    detail: string;
}) { return <div className={styles.stat}><small>{label}</small><strong>{value}</strong><span>{detail}</span></div>; }
function MedForm({ initial, submit, busy }: {
    initial: Medication | null;
    submit: (v: MedicationInput) => void;
    busy: boolean;
}) {
    const [name, setName] = useState(initial?.name ?? '');
    const [dosage, setDosage] = useState(initial?.dosage ?? '');
    const [instructions, setInstructions] = useState(initial?.instructions ?? '');
    const [start, setStart] = useState(initial?.start_date ?? dateKey(new Date()));
    const [end, setEnd] = useState(initial?.end_date ?? dateKey(new Date()));
    const [times, setTimes] = useState(initial?.schedule ?? ['08:00']);
    function handle(e: FormEvent) { e.preventDefault(); submit({ name, dosage, instructions, start_date: start, end_date: end, schedule: times }); }
    return <form className={styles.form} onSubmit={handle}><label>Название препарата<input required maxLength={200} value={name} onChange={e => setName(e.target.value)} placeholder="Название из назначения врача"/></label><label>Дозировка<input required maxLength={100} value={dosage} onChange={e => setDosage(e.target.value)} placeholder="Например, 1 таблетка"/></label><div className={styles.two}><label>Начало курса<input type="date" required value={start} onChange={e => setStart(e.target.value)}/></label><label>Конец курса<input type="date" required min={start} value={end} onChange={e => setEnd(e.target.value)}/></label></div><label>Время ежедневного приёма</label>{times.map((t, i) => <div className={styles.timeRow} key={i}><input aria-label={`Время ${i + 1}`} type="time" required value={t} onChange={e => setTimes(old => old.map((v, j) => j === i ? e.target.value : v))}/><Button type="button" variant="ghost" disabled={times.length === 1} onClick={() => setTimes(old => old.filter((_, j) => j !== i))}>Удалить</Button></div>)}<Button type="button" variant="secondary" disabled={times.length >= 8} onClick={() => setTimes(old => [...old, '20:00'])}>+ Добавить время</Button><label>Комментарий<textarea maxLength={500} value={instructions} onChange={e => setInstructions(e.target.value)}/></label><Button disabled={busy} type="submit">Сохранить назначение</Button></form>;
}
export function MedTrack() {
    const [tab, setTab] = useState<Tab>('Сегодня');
    const [now, setNow] = useState(localNow);
    const today = now.slice(0, 10);
    const [historyDate, setHistoryDate] = useState(today);
    const [period, setPeriod] = useState(7);
    const [modal, setModal] = useState(false);
    const [editing, setEditing] = useState<Medication | null>(null);
    const [search, setSearch] = useState('');
    const [error, setError] = useState('');
    useEffect(() => { const timer = setInterval(() => setNow(localNow()), 30000); return () => clearInterval(timer); }, []);
    const qc = useQueryClient();
    const refresh = () => qc.invalidateQueries({ queryKey: ['medtrack'] });
    const meds = useQuery({ queryKey: ['medtrack', 'medications'], queryFn: medApi.list });
    const selected = tab === 'История' ? historyDate : today;
    const intakes = useQuery({ queryKey: ['medtrack', 'intakes', selected], queryFn: () => medApi.intakes(selected, selected) });
    const analytics = useQuery({ queryKey: ['medtrack', 'analytics', period, now], queryFn: () => medApi.analytics(daysAgo(period - 1), today, now) });
    const save = useMutation({ mutationFn: (data: MedicationInput) => editing ? medApi.update(editing.id, data) : medApi.create(data), onSuccess: () => { setModal(false); setError(''); void refresh(); }, onError: e => setError(e.message) });
    const remove = useMutation({ mutationFn: medApi.remove, onSuccess: () => { setError(''); void refresh(); }, onError: e => setError(e.message) });
    const update = useMutation({ mutationFn: ({ id, status }: {
            id: number;
            status: Status;
        }) => medApi.status(id, status, localNow()), onSuccess: () => { setError(''); void refresh(); }, onError: e => setError(e.message) });
    const open = (med: Medication | null) => { setEditing(med); setError(''); setModal(true); };
    const items = intakes.data ?? [];
    const a = analytics.data;
    const busy = save.isPending || remove.isPending || update.isPending;
    const queryError = meds.error || intakes.error || analytics.error;
    const rows = () => items.length ? items.map(item => <IntakeRow key={item.id} item={item} now={now} busy={busy} save={(id, status) => update.mutate({ id, status })}/>) : <div className={styles.empty}>Нет запланированных приёмов на эту дату.</div>;
    return <div className={styles.shell}><aside className={styles.sidebar}><div className={styles.brand}><span>✚</span><div>MedTrack<small>Дневник лечения</small></div></div><div className={styles.navLabel}>РАЗДЕЛЫ</div><nav>{tabs.map((t, i) => <button key={t} aria-current={tab === t ? 'page' : undefined} className={tab === t ? styles.active : ''} onClick={() => { setTab(t); setError(''); }}><span>{['◷', '✚', '▤', '▥'][i]}</span><span className={styles.desktopLabel}>{t}</span><span className={styles.mobileLabel}>{['Сегодня', 'Препараты', 'История', 'Аналитика'][i]}</span></button>)}</nav><div className={styles.sideNote}><strong>Учебный проект</strong><small>Демонстрационные данные<br />Не заменяет консультацию врача</small></div></aside><main className={styles.main}><header className={styles.header}><div><div className={styles.kicker}>ЛИЧНЫЙ ДНЕВНИК / {tab.toUpperCase()}</div><h1>{tab === 'Сегодня' ? 'План лечения на сегодня' : tab}</h1><p>{tab === 'Сегодня' ? formatDate(today) : tab === 'Мои препараты' ? 'Управление расписанием приёма' : tab === 'История' ? 'Журнал запланированных и отмеченных приёмов' : 'Динамика выполнения назначений'}</p></div><Button onClick={() => open(null)}>+ Назначение</Button></header>{error && !modal && <ErrorBanner message={error}/>} {queryError && <ErrorBanner message={queryError.message} onRetry={() => void refresh()}/>} {(meds.isPending || (tab === 'Сегодня' || tab === 'История') && intakes.isPending || tab === 'Аналитика' && analytics.isPending) ? <Spinner /> : <>
 {tab === 'Сегодня' && <><div className={styles.stats}><Stat label="На сегодня" value={items.length} detail="запланировано"/><Stat label="Принято" value={items.filter(i => i.status === 'taken').length} detail="отмечено пациентом"/><Stat label="Осталось" value={items.filter(i => i.status === 'pending').length} detail="без отметки"/></div><section className={styles.panel}><div className={styles.panelHead}><h2>Расписание</h2><span>{formatDate(today)}</span></div>{rows()}</section><section className={styles.notice}><strong>Ваши отметки за {period} дней: {a ? rate(a) : '—'}</strong><p>Показатель учитывает наступившие приёмы и отмеченные заранее приёмы. Это самоотчёт, а не клиническая оценка.</p></section></>}
 {tab === 'Мои препараты' && <section className={styles.panel}><div className={styles.panelHead}><h2>Назначения</h2><input aria-label="Поиск по названию" placeholder="Поиск по названию" value={search} onChange={e => setSearch(e.target.value)}/></div><div className={styles.cards}>{(meds.data ?? []).filter(m => m.name.toLowerCase().includes(search.toLowerCase())).map(m => <article key={m.id} className={styles.card}><div className={styles.medIcon}>✚</div><h3>{m.name}</h3><p>{m.dosage}</p><small>{formatDate(m.start_date)} — {formatDate(m.end_date)}</small><div className={styles.times}>{m.schedule.map(t => <span key={t}>{t}</span>)}</div><p>{m.instructions || 'Без комментария'}</p><div className={styles.actions}><Button variant="secondary" size="sm" disabled={busy} onClick={() => open(m)}>Изменить</Button><Button variant="ghost" size="sm" disabled={busy} onClick={() => { if (confirm('Удалить назначение и его неотмеченное расписание?'))
            remove.mutate(m.id); }}>Удалить</Button></div></article>)}</div>{!(meds.data ?? []).filter(m => m.name.toLowerCase().includes(search.toLowerCase())).length && <div className={styles.empty}>Назначения не найдены.</div>}</section>}
 {tab === 'История' && <section className={styles.panel}><div className={styles.panelHead}><h2>{formatDate(historyDate)}</h2><input aria-label="Дата истории" type="date" max={today} value={historyDate} onChange={e => { if (e.target.value)
            setHistoryDate(e.target.value); }}/></div>{rows()}</section>}
 {tab === 'Аналитика' && a && <><div className={styles.filters}>{[7, 30].map(n => <Button key={n} variant={period === n ? 'primary' : 'secondary'} onClick={() => setPeriod(n)}>{n} дней</Button>)}</div><div className={styles.stats}><Stat label="Приверженность" value={rate(a)} detail="доля отмеченных приёмов"/><Stat label="Принято / план" value={`${a.taken} / ${a.planned}`} detail="наступившие и принятые"/><Stat label="Пропущено / без отметки" value={`${a.missed} / ${a.unmarked}`} detail="раздельный учёт"/></div><section className={styles.panel}><div className={styles.panelHead}><h2>Динамика по дням</h2><span>{period} дней</span></div><div className={styles.chart}>{a.daily.map(d => <div className={styles.barGroup} key={d.date} title={`${formatDate(d.date)}: ${rate(d)}`}><span>{d.rate === null ? '—' : `${d.rate}%`}</span><div className={styles.barTrack}><div style={{ height: `${d.rate ?? 0}%` }}/></div><small>{d.date.slice(8)}</small></div>)}</div></section><section className={styles.panel}><div className={styles.panelHead}><h2>По препаратам</h2></div>{a.by_medication.map((m, i) => <div key={i} className={styles.breakdown}><span>{m.name}</span><div className={styles.progress}><div style={{ width: `${m.rate ?? 0}%` }}/></div><strong>{rate(m)}</strong></div>)}<p className={styles.explain}>Если приёмов ещё не было, показатель не рассчитывается. Отсутствие отметки не доказывает пропуск лекарства.</p></section></>}
 </>}<footer>MedTrack · Учебный прототип · Только синтетические данные</footer></main><Modal open={modal} title={editing ? 'Изменить назначение' : 'Новое назначение'} onClose={() => { if (!busy) {
        setModal(false);
        setError('');
    } }}>{error && <ErrorBanner message={error}/>} {modal && <MedForm key={editing?.id ?? 'new'} initial={editing} busy={busy} submit={v => save.mutate(v)}/>}</Modal></div>;
}
