import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { API_BASE_URL, getAuthHeaders } from '../../utils/api';

const endpoint = API_BASE_URL + '/api/offline-orders';
const inputClass = 'block w-full rounded-lg border border-gray-300 px-3 py-2 mt-1';
const buttonClass = 'rounded-lg bg-gray-900 px-4 py-2 text-white disabled:opacity-50';

function OrderPhoto({ orderId, photo }) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl;
    async function load() {
      try {
        const res = await fetch(endpoint + '/' + orderId + '/photos/' + photo.id, {
          headers: getAuthHeaders(), signal: controller.signal,
        });
        if (!res.ok) throw new Error();
        const blob = await res.blob();
        if (!controller.signal.aborted) {
          objectUrl = URL.createObjectURL(blob);
          setUrl(objectUrl);
        }
      } catch { if (!controller.signal.aborted) setError(true); }
    }
    load();
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [orderId, photo.id]);
  if (!url) return <span>{error ? 'Could not load ' + photo.name : 'Loading photo…'}</span>;
  return <a href={url} download={photo.name} className="block w-28">
    <img src={url} alt={photo.name} className="aspect-square w-full object-cover rounded-lg" />
    <span className="block truncate text-xs">{photo.name}</span>
  </a>;
}

function OrderForm({ order, onSaved, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [received, setReceived] = useState('');
  const [requestId] = useState(() => crypto.randomUUID());
  async function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const files = data.getAll('photos').filter(file => file.size);
    if (files.length > 5 || files.some(file => file.size > 8 * 1024 * 1024)) {
      setError('Select up to 5 photos at a time, 8 MB each.'); return;
    }
    if (!files.length) data.delete('photos');
    data.set('requestId', requestId);
    setBusy(true);
    setError('');
    try {
      const res = await fetch(order ? endpoint + '/' + order._id + '/photos' : endpoint, {
        method: 'POST', headers: getAuthHeaders(), body: data,
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Could not save order.');
      onSaved(result.order);
    } catch (err) { setError(err.message); setBusy(false); }
  }
  return <form onSubmit={submit} className="p-5 rounded-xl border bg-white space-y-4">
    <h2 className="text-xl font-semibold">{order ? 'Add photos for ' + order.name : 'New offline order'}</h2>
    <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
      {!order && <>
        <label>Customer name<input required name="name" className={inputClass} /></label>
        <label>Mobile number<input required type="tel" name="mobile" placeholder="10-digit mobile number" className={inputClass} /></label>
        <label>Order received date<input required type="date" name="received" value={received} onChange={e => setReceived(e.target.value)} className={inputClass} /></label>
        <label>Delivery date<input required type="date" name="delivery" min={received} className={inputClass} /></label>
      </>}
      <label className="sm:col-span-2">Order photos <span className="text-gray-500">(JPG, PNG or WebP, up to 5 per upload, 8 MB each)</span>
        <input name="photos" required={Boolean(order)} type="file" multiple accept="image/jpeg,image/png,image/webp" className={inputClass} />
      </label>
    </fieldset>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <div className="flex gap-4"><button disabled={busy} className={buttonClass}>{busy ? 'Saving…' : 'Save'}</button>
      <button type="button" disabled={busy} onClick={onClose}>Cancel</button></div>
  </form>;
}

export default function OfflineOrders() {
  const [params] = useSearchParams();
  const [form, setForm] = useState(params.has('new') ? 'new' : null);
  const [rows, setRows] = useState([]);
  const [expanded, setExpanded] = useState('');
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await fetch(endpoint + '?offset=' + page * 25, { headers: getAuthHeaders(), signal: controller.signal });
        if (!res.ok) throw new Error('Could not load offline orders.');
        const data = await res.json();
        setRows(data.orders); setMore(data.hasMore);
      } catch (err) { if (!controller.signal.aborted) setError(err.message); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }
    load();
    return () => controller.abort();
  }, [page, revision]);
  function saved(order) {
    if (form === 'new') setPage(0);
    setForm(null); setExpanded(order._id); setRevision(value => value + 1);
  }
  return <div className="p-4 md:p-8 space-y-5">
    <header className="flex items-center justify-between gap-3"><h1 className="text-3xl font-bold">Offline Orders</h1>
      {!form && <button className={buttonClass} onClick={() => setForm('new')}>Add offline order</button>}</header>
    {form && <OrderForm key={form._id || 'new'} order={form === 'new' ? null : form} onSaved={saved} onClose={() => setForm(null)} />}
    {error ? <p role="alert">{error} <button onClick={() => setRevision(v => v + 1)}>Retry</button></p> : loading ? <p>Loading orders…</p> :
      rows.length === 0 ? <p>No offline orders yet.</p> : rows.map(row => <article key={row._id} className="bg-white border rounded-xl p-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-4"><strong>{row.name}</strong><a href={'tel:' + row.mobile}>{row.mobile}</a><span>Received {row.received}</span><span>Delivery {row.delivery}</span></div>
        <div className="flex gap-4 text-blue-700">
          {row.photos.length > 0 && <button aria-expanded={expanded === row._id} onClick={() => setExpanded(expanded === row._id ? '' : row._id)}>{expanded === row._id ? 'Hide' : 'Show'} photos ({row.photos.length})</button>}
          <button disabled={Boolean(form)} onClick={() => { setForm(row); window.scrollTo(0, 0); }}>Add photos</button>
        </div>
        {expanded === row._id && <div className="flex flex-wrap gap-3">{row.photos.map(photo => <OrderPhoto key={photo.id} orderId={row._id} photo={photo} />)}</div>}
      </article>)}
    {(page > 0 || more) && <div className="flex gap-4">
      <button disabled={!page || loading} onClick={() => setPage(page - 1)}>Previous</button>
      <button disabled={!more || loading} onClick={() => setPage(page + 1)}>Next</button>
    </div>}
  </div>;
}
