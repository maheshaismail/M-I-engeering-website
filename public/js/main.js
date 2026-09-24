document.addEventListener('DOMContentLoaded', ()=>{
  const mapPreview = document.querySelector('.map-preview');
  if(mapPreview) {
    const canvas = mapPreview.querySelector('.map-canvas');
    let zoom = 1;
    const updateZoom = () => {
      canvas.style.transform = `scale(${zoom})`;
      mapPreview.querySelector('.map-zoom-out').disabled = zoom <= 1;
      mapPreview.querySelector('.map-zoom-in').disabled = zoom >= 1.8;
    };
    mapPreview.querySelector('.map-zoom-in').addEventListener('click', () => { zoom = Math.min(1.8, zoom + .2); updateZoom(); });
    mapPreview.querySelector('.map-zoom-out').addEventListener('click', () => { zoom = Math.max(1, zoom - .2); updateZoom(); });
    updateZoom();
  }

  document.querySelectorAll('form[data-confirm]').forEach(form => form.addEventListener('submit', event => {
    if(!window.confirm(form.dataset.confirm)) event.preventDefault();
  }));

  const iq = document.getElementById('inquiryForm');
  if(iq) iq.addEventListener('submit', async e=>{
    e.preventDefault();
    const data = Object.fromEntries(new FormData(iq).entries());
    const res = await fetch('/api/inquiry',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    const json = await res.json();
    if(json.success) alert('Inquiry submitted. We will contact you shortly.');
    else alert('Submission failed');
    iq.reset();
  });

  const careerForm = document.getElementById('careerForm');
  if(careerForm) careerForm.addEventListener('submit', async e=>{
    e.preventDefault();
    const fd = new FormData(careerForm);
    const res = await fetch('/api/careers',{method:'POST',body:fd});
    const json = await res.json();
    if(json.success) alert('Application submitted.'); else alert('Failed');
    careerForm.reset();
  });

  const tenderForm = document.getElementById('tenderForm');
  if(tenderForm) tenderForm.addEventListener('submit', async e=>{
    e.preventDefault();
    const status = tenderForm.querySelector('.form-status');
    const submitButton = tenderForm.querySelector('button[type="submit"]');
    status.textContent = 'Submitting...';
    submitButton.disabled = true;
    try {
      const res = await fetch('/api/tender',{method:'POST',body:new FormData(tenderForm)});
      const json = await res.json();
      if(!res.ok && !json.success) throw new Error(json.error || 'Submission failed');
      status.textContent = json.emailSent === false
        ? 'Tender saved, but email notification could not be sent. Our team can still access it.'
        : 'Tender submitted successfully. Our team will review it shortly.';
      tenderForm.reset();
    } catch (error) {
      status.textContent = error.message || 'Submission failed. Please try again.';
    } finally {
      submitButton.disabled = false;
    }
  });
});
