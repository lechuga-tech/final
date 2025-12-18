// Script para landing page
document.addEventListener('DOMContentLoaded', function() {
  console.log('✅ Landing page cargada');

  // Botones
  const btnComenzar = document.querySelector('.btn-primary');
  btnComenzar.addEventListener('click', function() {
    alert('¡Próximamente! Registro en desarrollo');
  });
});

// Smooth scroll
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
  anchor.addEventListener('click', function (e) {
    e.preventDefault();
    const target = document.querySelector(this.getAttribute('href'));
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  });
});
