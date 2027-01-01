import React from 'react';
import ContactUs from '../components/Footer/ContactUs';
import MobileContactView from '../components/MobileContactView';

const ContactPage = () => {
  return (
    <>
      <MobileContactView />
      <main className="hidden md:block w-full min-h-screen bg-white">
        <ContactUs />
      </main>
    </>
  );
};

export default ContactPage;
