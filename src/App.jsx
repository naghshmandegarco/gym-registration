import { useState, useEffect } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, doc, onSnapshot, collection, query, addDoc, updateDoc, deleteDoc } from 'firebase/firestore';

// Main App component
export default function App() {
  const [db, setDb] = useState(null);
  const [auth, setAuth] = useState(null);
  const [userId, setUserId] = useState(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [registrations, setRegistrations] = useState([]);
  const [coaches, setCoaches] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [currentPage, setCurrentPage] = useState('registration');
  const [editingRegistration, setEditingRegistration] = useState(null);

  // Form states for different pages
  const [registrationForm, setRegistrationForm] = useState({
    studentName: '',
    coachName: '',
    referrer: 'باشگاه',
    date: '',
    sessions: '',
    price: '',
    hall: ''
  });
  const [coachForm, setCoachForm] = useState({ coachName: '' });
  const [reportFilters, setReportFilters] = useState({
    startDate: '',
    endDate: '',
    studentName: '',
    coachName: '',
    hall: ''
  });

  // Initialize Firebase and set up authentication.
  useEffect(() => {
    try {
      const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : null;
      if (!firebaseConfig) throw new Error("Firebase config is not available.");
      
      const app = initializeApp(firebaseConfig);
      const firestore = getFirestore(app);
      const authInstance = getAuth(app);
      
      setDb(firestore);
      setAuth(authInstance);

      const unsubscribe = onAuthStateChanged(authInstance, async (user) => {
        if (user) setUserId(user.uid);
        else {
          try {
            await signInAnonymously(authInstance);
          } catch (error) {
            console.error("Anonymous sign-in failed:", error);
          }
        }
        setIsAuthReady(true);
      });

      if (typeof __initial_auth_token !== 'undefined') {
        signInWithCustomToken(authInstance, __initial_auth_token).catch((err) => {
          console.error("Custom token sign-in failed:", err);
          signInAnonymously(authInstance);
        });
      } else {
        signInAnonymously(authInstance);
      }
      return () => unsubscribe();
    } catch (err) {
      console.error("Firebase initialization failed:", err);
      setError("خطا در اتصال به پایگاه داده. لطفاً دوباره تلاش کنید.");
      setIsLoading(false);
    }
  }, []);

  // Set up real-time listener for registrations and coaches.
  useEffect(() => {
    if (isAuthReady && db && userId) {
      const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
      const registrationsCollectionPath = `artifacts/${appId}/public/data/gymRegistrations`;
      const coachesCollectionPath = `artifacts/${appId}/public/data/gymCoaches`;

      // Listener for registrations
      const unsubscribeRegistrations = onSnapshot(collection(db, registrationsCollectionPath), (querySnapshot) => {
        const registrationsArray = [];
        querySnapshot.forEach((doc) => {
          registrationsArray.push({ id: doc.id, ...doc.data() });
        });
        registrationsArray.sort((a, b) => new Date(b.date) - new Date(a.date));
        setRegistrations(registrationsArray);
        setIsLoading(false);
      }, (err) => {
        console.error("Failed to fetch registrations:", err);
        setError("خطا در بارگذاری داده‌های ثبت‌نام.");
        setIsLoading(false);
      });

      // Listener for coaches
      const unsubscribeCoaches = onSnapshot(collection(db, coachesCollectionPath), (querySnapshot) => {
        const coachesArray = [];
        querySnapshot.forEach((doc) => {
          coachesArray.push({ id: doc.id, ...doc.data() });
        });
        coachesArray.sort((a, b) => a.coachName.localeCompare(b.coachName));
        setCoaches(coachesArray);
      }, (err) => {
        console.error("Failed to fetch coaches:", err);
        setError("خطا در بارگذاری داده‌های مربیان.");
      });

      return () => {
        unsubscribeRegistrations();
        unsubscribeCoaches();
      };
    }
  }, [isAuthReady, db, userId]);

  // Handle form input changes for the registration form.
  const handleRegistrationChange = (e) => {
    const { name, value } = e.target;
    setRegistrationForm({ ...registrationForm, [name]: value });
  };

  // Handle submission of the registration form (add or edit).
  const handleRegistrationSubmit = async (e) => {
    e.preventDefault();
    if (!db) return;
    setError('');
    setSuccessMessage('');

    if (!registrationForm.studentName || !registrationForm.coachName || !registrationForm.date || !registrationForm.sessions || !registrationForm.price || !registrationForm.hall) {
      setError("لطفاً همه فیلدها را پر کنید.");
      return;
    }

    try {
      const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
      const collectionPath = `artifacts/${appId}/public/data/gymRegistrations`;
      
      const registrationData = {
        ...registrationForm,
        sessions: parseInt(registrationForm.sessions, 10),
        price: parseInt(registrationForm.price, 10),
      };

      if (editingRegistration) {
        // Update existing registration
        await updateDoc(doc(db, collectionPath, editingRegistration.id), registrationData);
        setSuccessMessage("ثبت‌نام با موفقیت ویرایش شد!");
        setEditingRegistration(null);
      } else {
        // Add new registration
        await addDoc(collection(db, collectionPath), { ...registrationData, createdAt: new Date().toISOString() });
        setSuccessMessage("ثبت‌نام با موفقیت انجام شد!");
      }
      
      // Reset form after submission
      setRegistrationForm({
        studentName: '',
        coachName: '',
        referrer: 'باشگاه',
        date: '',
        sessions: '',
        price: '',
        hall: ''
      });
    } catch (err) {
      console.error("Failed to save registration:", err);
      setError("خطا در ذخیره اطلاعات. لطفاً دوباره تلاش کنید.");
    }
  };

  // Handles clicking the edit button for a registration.
  const handleEditRegistration = (reg) => {
    setEditingRegistration(reg);
    setRegistrationForm({
      studentName: reg.studentName,
      coachName: reg.coachName,
      referrer: reg.referrer,
      date: reg.date,
      sessions: reg.sessions,
      price: reg.price,
      hall: reg.hall
    });
    setCurrentPage('registration');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Handles clicking the delete button for a registration.
  const handleDeleteRegistration = async (id) => {
    if (window.confirm("آیا از حذف این ثبت‌نام مطمئن هستید؟")) {
      try {
        const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
        const collectionPath = `artifacts/${appId}/public/data/gymRegistrations`;
        await deleteDoc(doc(db, collectionPath, id));
        setSuccessMessage("ثبت‌نام با موفقیت حذف شد.");
      } catch (err) {
        console.error("Failed to delete registration:", err);
        setError("خطا در حذف ثبت‌نام.");
      }
    }
  };

  // Handles clicking the cancel button for an edit.
  const handleCancelEdit = () => {
    setEditingRegistration(null);
    setRegistrationForm({
      studentName: '',
      coachName: '',
      referrer: 'باشگاه',
      date: '',
      sessions: '',
      price: '',
      hall: ''
    });
  };

  // Handle input changes for the coach form.
  const handleCoachChange = (e) => {
    const { value } = e.target;
    setCoachForm({ coachName: value });
  };

  // Handle submission of the coach form.
  const handleCoachSubmit = async (e) => {
    e.preventDefault();
    if (!db) return;
    setError('');
    setSuccessMessage('');

    if (!coachForm.coachName) {
      setError("لطفاً نام مربی را وارد کنید.");
      return;
    }

    try {
      const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
      const collectionPath = `artifacts/${appId}/public/data/gymCoaches`;
      await addDoc(collection(db, collectionPath), { coachName: coachForm.coachName });
      setSuccessMessage("مربی با موفقیت اضافه شد!");
      setCoachForm({ coachName: '' });
    } catch (err) {
      console.error("Failed to add coach:", err);
      setError("خطا در اضافه کردن مربی. لطفاً دوباره تلاش کنید.");
    }
  };

  // Handles clicking the delete button for a coach.
  const handleDeleteCoach = async (id) => {
    if (window.confirm("آیا از حذف این مربی مطمئن هستید؟")) {
      try {
        const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
        const collectionPath = `artifacts/${appId}/public/data/gymCoaches`;
        // Check if there are any registrations with this coach before deleting.
        const coachToDelete = coaches.find(c => c.id === id);
        const registrationsWithCoach = registrations.filter(reg => reg.coachName === coachToDelete.coachName);
        if (registrationsWithCoach.length > 0) {
          setError("این مربی دارای ثبت‌نام است و نمی‌توانید آن را حذف کنید.");
          return;
        }

        await deleteDoc(doc(db, collectionPath, id));
        setSuccessMessage("مربی با موفقیت حذف شد.");
      } catch (err) {
        console.error("Failed to delete coach:", err);
        setError("خطا در حذف مربی.");
      }
    }
  };

  // Handle input changes for report filters.
  const handleReportFilterChange = (e) => {
    const { name, value } = e.target;
    setReportFilters({ ...reportFilters, [name]: value });
  };

  // Filter registrations based on the report filters.
  const filteredRegistrations = registrations.filter(reg => {
    const isStudentMatch = reportFilters.studentName ? reg.studentName.includes(reportFilters.studentName) : true;
    const isCoachMatch = reportFilters.coachName ? reg.coachName === reportFilters.coachName : true;
    const isHallMatch = reportFilters.hall ? reg.hall.includes(reportFilters.hall) : true;
    const isDateMatch = (reportFilters.startDate && reportFilters.endDate) ? (reg.date >= reportFilters.startDate && reg.date <= reportFilters.endDate) : true;
    return isStudentMatch && isCoachMatch && isHallMatch && isDateMatch;
  });

  // Calculate the total price of filtered registrations.
  const totalReportPrice = filteredRegistrations.reduce((sum, reg) => sum + (reg.price || 0), 0);

  // Render the application UI.
  return (
    <div dir="rtl" className="min-h-screen bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50 p-4 font-sans text-right">
      <div className="container mx-auto max-w-5xl p-6 bg-white rounded-3xl shadow-2xl border border-gray-100 transform transition-all hover:scale-[1.01] duration-300">
        
        {/* Navigation Bar */}
        <nav className="mb-8 flex justify-center space-x-2 rtl:space-x-reverse flex-wrap gap-2">
          <button
            onClick={() => setCurrentPage('registration')}
            className={`px-6 py-2 rounded-full font-bold transition-all duration-300 ${
              currentPage === 'registration'
                ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-lg'
                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            ثبت‌نام جدید
          </button>
          <button
            onClick={() => setCurrentPage('coaches')}
            className={`px-6 py-2 rounded-full font-bold transition-all duration-300 ${
              currentPage === 'coaches'
                ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-lg'
                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            مدیریت مربیان
          </button>
          <button
            onClick={() => setCurrentPage('reports')}
            className={`px-6 py-2 rounded-full font-bold transition-all duration-300 ${
              currentPage === 'reports'
                ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-lg'
                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            گزارشات
          </button>
        </nav>

        {/* Display loading, error, or success messages */}
        {isLoading && (
          <div className="flex justify-center items-center py-10">
            <svg className="animate-spin h-8 w-8 text-indigo-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            <p className="mr-3 text-lg text-gray-600">در حال بارگذاری اطلاعات...</p>
          </div>
        )}
        {error && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-xl relative mb-6" role="alert">
            <strong className="font-bold">خطا:</strong>
            <span className="block sm:inline mr-2">{error}</span>
          </div>
        )}
        {successMessage && (
          <div className="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded-xl relative mb-6" role="alert">
            <strong className="font-bold">موفقیت:</strong>
            <span className="block sm:inline mr-2">{successMessage}</span>
          </div>
        )}

        {/* --- Registration Page --- */}
        {currentPage === 'registration' && (
          <>
            <section className="mb-10 p-6 bg-white rounded-2xl shadow-lg border border-gray-100">
              <h2 className="text-2xl font-bold text-gray-800 mb-6 border-b pb-3">
                {editingRegistration ? 'ویرایش ثبت‌نام' : 'فرم ثبت‌نام جدید'}
              </h2>
              <form onSubmit={handleRegistrationSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label htmlFor="studentName" className="block text-sm font-medium text-gray-700 mb-1">
                    نام شاگرد
                  </label>
                  <input
                    id="studentName"
                    name="studentName"
                    type="text"
                    value={registrationForm.studentName}
                    onChange={handleRegistrationChange}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all duration-200"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="coachName" className="block text-sm font-medium text-gray-700 mb-1">
                    نام مربی
                  </label>
                  <select
                    id="coachName"
                    name="coachName"
                    value={registrationForm.coachName}
                    onChange={handleRegistrationChange}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all duration-200"
                    required
                  >
                    <option value="">یک مربی را انتخاب کنید</option>
                    {coaches.map(coach => (
                      <option key={coach.id} value={coach.coachName}>{coach.coachName}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="referrer" className="block text-sm font-medium text-gray-700 mb-1">
                    معرف
                  </label>
                  <select
                    id="referrer"
                    name="referrer"
                    value={registrationForm.referrer}
                    onChange={handleRegistrationChange}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all duration-200"
                  >
                    <option value="باشگاه">باشگاه</option>
                    <option value="مربی">مربی</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="date" className="block text-sm font-medium text-gray-700 mb-1">
                    تاریخ ثبت‌نام
                  </label>
                  <input
                    id="date"
                    name="date"
                    type="date"
                    value={registrationForm.date}
                    onChange={handleRegistrationChange}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all duration-200"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="sessions" className="block text-sm font-medium text-gray-700 mb-1">
                    تعداد جلسات
                  </label>
                  <input
                    id="sessions"
                    name="sessions"
                    type="number"
                    value={registrationForm.sessions}
                    onChange={handleRegistrationChange}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all duration-200"
                    min="1"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="price" className="block text-sm font-medium text-gray-700 mb-1">
                    قیمت (تومان)
                  </label>
                  <input
                    id="price"
                    name="price"
                    type="number"
                    value={registrationForm.price}
                    onChange={handleRegistrationChange}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all duration-200"
                    min="0"
                    required
                  />
                </div>
                <div className="md:col-span-2">
                  <label htmlFor="hall" className="block text-sm font-medium text-gray-700 mb-1">
                    سالن
                  </label>
                  <input
                    id="hall"
                    name="hall"
                    type="text"
                    value={registrationForm.hall}
                    onChange={handleRegistrationChange}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all duration-200"
                    required
                  />
                </div>
                <div className="md:col-span-2 mt-4 flex justify-center space-x-4 rtl:space-x-reverse">
                  <button
                    type="submit"
                    className="w-full md:w-auto px-8 py-3 bg-gradient-to-r from-indigo-500 to-purple-600 text-white font-bold rounded-full shadow-lg hover:from-indigo-600 hover:to-purple-700 focus:outline-none focus:ring-4 focus:ring-purple-300 transition-all duration-300 transform hover:scale-105"
                  >
                    {editingRegistration ? 'ویرایش ثبت‌نام' : 'ثبت ثبت‌نام'}
                  </button>
                  {editingRegistration && (
                    <button
                      type="button"
                      onClick={handleCancelEdit}
                      className="w-full md:w-auto px-8 py-3 bg-gray-300 text-gray-800 font-bold rounded-full shadow-lg hover:bg-gray-400 focus:outline-none focus:ring-4 focus:ring-gray-300 transition-all duration-300 transform hover:scale-105"
                    >
                      انصراف
                    </button>
                  )}
                </div>
              </form>
            </section>
            
            <section>
              <h2 className="text-2xl font-bold text-gray-800 mb-6 border-b pb-3">
                لیست ثبت‌نام‌ها
              </h2>
              {registrations.length === 0 && !isLoading ? (
                <p className="text-center text-gray-500 py-6">
                  هنوز هیچ ثبت‌نامی انجام نشده است.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {registrations.map((reg) => (
                    <div key={reg.id} className="bg-white p-6 rounded-2xl shadow-md border border-gray-100 transition-all duration-200 hover:shadow-xl">
                      <h3 className="text-xl font-bold text-indigo-700 mb-2">{reg.studentName}</h3>
                      <div className="text-sm text-gray-600 space-y-2">
                        <p><strong className="font-semibold text-gray-800">مربی:</strong> {reg.coachName}</p>
                        <p><strong className="font-semibold text-gray-800">معرف:</strong> {reg.referrer}</p>
                        <p><strong className="font-semibold text-gray-800">تاریخ:</strong> {reg.date}</p>
                        <p><strong className="font-semibold text-gray-800">جلسات:</strong> {reg.sessions} جلسه</p>
                        <p><strong className="font-semibold text-gray-800">قیمت:</strong> {reg.price} تومان</p>
                        <p><strong className="font-semibold text-gray-800">سالن:</strong> {reg.hall}</p>
                      </div>
                      <div className="flex justify-end space-x-2 rtl:space-x-reverse mt-4">
                        <button
                          onClick={() => handleEditRegistration(reg)}
                          className="px-4 py-2 text-sm bg-yellow-400 text-white rounded-lg shadow-md hover:bg-yellow-500"
                        >
                          ویرایش
                        </button>
                        <button
                          onClick={() => handleDeleteRegistration(reg.id)}
                          className="px-4 py-2 text-sm bg-red-500 text-white rounded-lg shadow-md hover:bg-red-600"
                        >
                          حذف
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* --- Coaches Management Page --- */}
        {currentPage === 'coaches' && (
          <section className="p-6 bg-white rounded-2xl shadow-lg border border-gray-100">
            <h2 className="text-2xl font-bold text-gray-800 mb-6 border-b pb-3">
              مدیریت مربیان
            </h2>
            <form onSubmit={handleCoachSubmit} className="flex flex-col md:flex-row gap-4 mb-8">
              <div className="flex-grow">
                <label htmlFor="newCoach" className="block text-sm font-medium text-gray-700 mb-1">
                  نام مربی جدید
                </label>
                <input
                  id="newCoach"
                  name="coachName"
                  type="text"
                  value={coachForm.coachName}
                  onChange={handleCoachChange}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all duration-200"
                  required
                />
              </div>
              <div className="md:self-end">
                <button
                  type="submit"
                  className="w-full md:w-auto px-6 py-2 bg-indigo-500 text-white font-bold rounded-lg shadow-md hover:bg-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-300 transition-colors duration-200"
                >
                  افزودن مربی
                </button>
              </div>
            </form>

            <h3 className="text-xl font-bold text-gray-700 mb-4">
              لیست مربیان:
            </h3>
            {coaches.length === 0 ? (
              <p className="text-gray-500">هنوز هیچ مربی‌ای اضافه نشده است.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {coaches.map(coach => (
                  <div key={coach.id} className="bg-gray-50 border border-gray-200 rounded-lg p-4 shadow-sm text-center flex justify-between items-center">
                    <span className="font-semibold text-lg text-gray-800">{coach.coachName}</span>
                    <button
                      onClick={() => handleDeleteCoach(coach.id)}
                      className="text-red-500 hover:text-red-700 transition-colors duration-200"
                      title="حذف مربی"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm6 0a1 1 0 112 0v6a1 1 0 11-2 0V8z" clipRule="evenodd" />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* --- Reports Page --- */}
        {currentPage === 'reports' && (
          <section className="p-6 bg-white rounded-2xl shadow-lg border border-gray-100">
            <h2 className="text-2xl font-bold text-gray-800 mb-6 border-b pb-3">
              گزارشات ثبت‌نام
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
              <div>
                <label htmlFor="reportStartDate" className="block text-sm font-medium text-gray-700 mb-1">
                  از تاریخ
                </label>
                <input
                  id="reportStartDate"
                  name="startDate"
                  type="date"
                  value={reportFilters.startDate}
                  onChange={handleReportFilterChange}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label htmlFor="reportEndDate" className="block text-sm font-medium text-gray-700 mb-1">
                  تا تاریخ
                </label>
                <input
                  id="reportEndDate"
                  name="endDate"
                  type="date"
                  value={reportFilters.endDate}
                  onChange={handleReportFilterChange}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label htmlFor="reportStudentName" className="block text-sm font-medium text-gray-700 mb-1">
                  نام شاگرد
                </label>
                <input
                  id="reportStudentName"
                  name="studentName"
                  type="text"
                  value={reportFilters.studentName}
                  onChange={handleReportFilterChange}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label htmlFor="reportCoachName" className="block text-sm font-medium text-gray-700 mb-1">
                  نام مربی
                </label>
                <select
                  id="reportCoachName"
                  name="coachName"
                  value={reportFilters.coachName}
                  onChange={handleReportFilterChange}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">همه</option>
                  {coaches.map(coach => (
                    <option key={coach.id} value={coach.coachName}>{coach.coachName}</option>
                  ))}
                </select>
              </div>
              <div className="lg:col-span-4">
                <label htmlFor="reportHall" className="block text-sm font-medium text-gray-700 mb-1">
                  سالن
                </label>
                <input
                  id="reportHall"
                  name="hall"
                  type="text"
                  value={reportFilters.hall}
                  onChange={handleReportFilterChange}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            {/* Total Price Summary */}
            <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4 mb-8 flex justify-between items-center shadow-inner">
                <span className="text-lg font-bold text-indigo-800">مجموع کل قیمت‌ها:</span>
                <span className="text-2xl font-extrabold text-indigo-900">{totalReportPrice.toLocaleString()} تومان</span>
            </div>

            <h3 className="text-xl font-bold text-gray-700 mb-4">
              نتایج گزارش ({filteredRegistrations.length} مورد)
            </h3>
            {filteredRegistrations.length === 0 ? (
              <p className="text-center text-gray-500 py-6">
                هیچ موردی با فیلترهای اعمال شده یافت نشد.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredRegistrations.map((reg) => (
                  <div key={reg.id} className="bg-white p-6 rounded-2xl shadow-md border border-gray-100 transition-all duration-200 hover:shadow-xl">
                    <h3 className="text-xl font-bold text-indigo-700 mb-2">{reg.studentName}</h3>
                    <div className="text-sm text-gray-600 space-y-2">
                      <p><strong className="font-semibold text-gray-800">مربی:</strong> {reg.coachName}</p>
                      <p><strong className="font-semibold text-gray-800">معرف:</strong> {reg.referrer}</p>
                      <p><strong className="font-semibold text-gray-800">تاریخ:</strong> {reg.date}</p>
                      <p><strong className="font-semibold text-gray-800">جلسات:</strong> {reg.sessions} جلسه</p>
                      <p><strong className="font-semibold text-gray-800">قیمت:</strong> {reg.price} تومان</p>
                      <p><strong className="font-semibold text-gray-800">سالن:</strong> {reg.hall}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
        
        <div className="mt-8 pt-4 border-t border-gray-200 text-sm text-gray-500 text-center">
            <p>
                شناسه کاربری شما: <span className="font-mono text-gray-700">{userId}</span>
            </p>
            <p className="mt-2">
              (از این شناسه می‌توانید برای شناسایی خود در این برنامه استفاده کنید.)
            </p>
        </div>
      </div>
    </div>
  );
}

