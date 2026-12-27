const night=document.getElementById('night')
if(night){
  function setNight(on){
    document.documentElement.classList.toggle('night',on)
    night.textContent=on?'日读':'夜读'
    night.setAttribute('aria-pressed',String(on))
  }
  try{setNight(localStorage.getItem('kiki-night')==='1')}catch{}
  night.onclick=()=>{
    const on=!document.documentElement.classList.contains('night')
    setNight(on)
    try{localStorage.setItem('kiki-night',on?'1':'0')}catch{}
  }
}
