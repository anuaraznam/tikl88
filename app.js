'use strict';
const $=id=>document.getElementById(id);
function read(key){try{const value=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(value)?value:[]}catch{return []}}
function save(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
const marks=read('alumni-marks-v1').filter(x=>typeof x==='string').slice(-50);
function render(){const board=$('wall-board');board.querySelectorAll('.visitor').forEach(n=>n.remove());marks.forEach(name=>{const el=document.createElement('span');el.className='visitor mark';el.textContent=name+' was here';board.append(el)})}
render();$('wall-form').addEventListener('submit',e=>{e.preventDefault();const name=$('nickname').value.trim();if(!name){alert('Please enter a nickname first.');return}if(name.length>30){alert('Nickname must be 30 characters or fewer.');return}marks.push(name);if(marks.length>50)marks.shift();if(!save('alumni-marks-v1',marks))alert('Browser storage unavailable; mark is temporary.');render();e.target.reset()});
$('order-form').addEventListener('submit',e=>{e.preventDefault();const size=$('size').value,quantity=Number($('qty').value);if(!size){alert('Please choose a size first.');return}if(!Number.isInteger(quantity)||quantity<1||quantity>10){alert('Quantity must be a whole number between 1 and 10.');return}const orders=read('alumni-test-orders-v1');orders.push({size,quantity,createdAt:new Date().toISOString()});$('order-status').textContent=save('alumni-test-orders-v1',orders.slice(-100))?'Test preorder saved on this device. No real order placed.':'Unable to save test preorder in this browser.'});

const unitPrice=()=>['XXL','3XL','4XL'].includes($('size').value)?8869:6988;
const money=cents=>'RM'+(cents/100).toFixed(2);
function updatePrice(){const q=Number($('qty').value);$('price').textContent=money(unitPrice());$('total').textContent=Number.isInteger(q)&&q>=1&&q<=10?money(unitPrice()*q):'—';}
$('size').addEventListener('change',updatePrice);$('qty').addEventListener('input',updatePrice);updatePrice();
document.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>{const image=$('gallery');image.src=button.dataset.view;image.alt=button.dataset.alt;$('zoom').href=button.dataset.view;document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));}));
document.querySelector('[data-view]').setAttribute('aria-pressed','true');document.querySelector('[data-view="back.webp"]').setAttribute('aria-pressed','false');
