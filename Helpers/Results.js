// What a controller answers with, like Json(), View() and File() in ASP.NET MVC.
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const cache = new Map(); // each file is read from disk once
const load = path => { if (!cache.has(path)) cache.set(path, readFileSync(new URL(path, root), 'utf8')); return cache.get(path); };
const escape = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// A tiny Razor: @ViewData["Name"], @RenderBody() and @Inline("path in wwwroot")
const render = (template, data, body = '') => template.replace(/@ViewData\["(\w+)"\]|@RenderBody\(\)|@Inline\("([^"]+)"\)/g,
  (_, key, file) => key ? escape(data[key]) : file ? load('wwwroot/' + file) : body);

export const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

// name: a file in Views without .html, like 'Home/Index'
export const view = (name, data = {}) => new Response(render(load('Views/Shared/_Layout.html'), data, render(load(`Views/${name}.html`), data).trim()),
  { headers: { 'Content-Type': 'text/html;charset=utf-8', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' } });

// path: a file in wwwroot
export const file = (path, type) => new Response(load('wwwroot/' + path).trim(), { headers: { 'Content-Type': type } });

export const notFound = () => new Response('Page not found', { status: 404 });
