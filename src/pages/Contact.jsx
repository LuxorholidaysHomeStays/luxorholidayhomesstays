import React, { useEffect, useState } from 'react';
import ContactUs from '../components/Footer/ContactUs';
import MobileContactView from '../components/MobileContactView';

const ContactPage = () => {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isMobile ? (
    <MobileContactView />
  ) : (
    <main className="w-full min-h-screen bg-white">
      <ContactUs />
    </main>
  );
};

export default ContactPage;
