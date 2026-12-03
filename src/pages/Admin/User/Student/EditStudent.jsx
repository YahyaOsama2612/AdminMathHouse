import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AddPage from "@/components/AddPage";
import PhoneField from "@/components/PhoneField";
import { phoneError } from "@/lib/countries";
import useGet from "@/hooks/useGet";
import useLazyGet from "@/hooks/useLazyGet";
import usePut from "@/hooks/usePut";
import Loader from "@/components/Loader";
import Errorpage from "@/components/Errorpage";

const EditStudent = () => {
  const navigate = useNavigate();
  const { id } = useParams();

  // 🔹 جلب بيانات الطالب الحالي
  const {
    data: studentRes,
    loading: loadingStudent,
    error: selectError,
  } = useGet(`/api/admin/student/${id}`);

  // 🔹 جلب البيانات الأولية (categories + grades الافتراضية)
  const {
    data: selectData,
    loading: loadingSelect,
    error: selectError2,
  } = useGet("/api/admin/student/select");

  // 🔹 جلب grades عند تغيير category
  const {
    data: gradesData,
    loading: loadingGrades,
    fetchData: fetchGrades,
  } = useLazyGet();

  const { putData } = usePut(`/api/admin/student/${id}`);
  // assistants (admins with the Assistant role) — one follows many students
  const { data: assistantsRes } = useGet("/api/admin/assistants/options");
  const assistantOptions = useMemo(
    () => [{ value: "", label: "No assistant" }, ...(assistantsRes?.data?.assistants || []).map((a) => ({ value: a.id, label: a.name }))],
    [assistantsRes],
  );


  // 🔹 قائمة grades المفلترة (null = استخدم الافتراضية)
  const [filteredGrades, setFilteredGrades] = useState(null);

  // 🔹 مزامنة filteredGrades عند وصول رد من fetchGrades
  useEffect(() => {
    if (gradesData?.data?.data?.grades !== undefined) {
      setFilteredGrades(gradesData.data.data.grades);
    }
  }, [gradesData]);

  const student = studentRes?.data?.data;

  // 🔹 عند تحميل بيانات الطالب → جلب grades الخاصة بـ category الطالب
  useEffect(() => {
    if (student?.category && selectData) {
      fetchGrades(`/api/admin/student/select?categoryId=${student.category}`);
    }
  }, [student?.category, selectData, fetchGrades]);

  const categoriesOptions = useMemo(() => {
    return (
      selectData?.data?.data?.categories?.map((cat) => ({
        value: cat.id,
        label: cat.name,
      })) || []
    );
  }, [selectData]);

  const gradesOptions = useMemo(() => {
    const grades = filteredGrades ?? selectData?.data?.data?.grades;
    return (
      grades?.map((g) => ({
        value: g.id || g,

        label: `Grade ${g.name || g}`,
      })) || []
    );
  }, [filteredGrades, selectData]);
  // 🔹 handler لتغيير category → إعادة تعيين grade وجلب grades الجديدة
  const handleCategoryChange = useCallback(
    async (selectedValue, setFormData) => {
      setFormData((prev) => ({ ...prev, grade: "" }));
      if (selectedValue) {
        setFilteredGrades(null);
        await fetchGrades(
          `/api/admin/student/select?categoryId=${selectedValue}`,
        );
      } else {
        setFilteredGrades(null);
      }
    },
    [fetchGrades],
  );

  const fields = useMemo(
    () => [
      {
        name: "firstname",
        label: "First Name",
        type: "text",
        required: true,
        placeholder: "Enter first name",
        section: "Account Information",
      },
      {
        name: "lastname",
        label: "Last Name",
        type: "text",
        required: true,
        placeholder: "Enter last name",
        section: "Account Information",
      },
      {
        name: "nickname",
        label: "Nickname",
        type: "text",
        placeholder: "Optional nickname",
        section: "Account Information",
      },
      {
        name: "email",
        label: "Email",
        type: "email",
        required: true,
        placeholder: "Enter email",
        section: "Account Information",
      },
      {
        name: "password",
        label: "New password",
        type: "password",
        placeholder: "Leave blank to keep the current password",
        section: "Account Information",
        // the current password can't be shown: it's saved encrypted. Typing one here gives the student a new password.
        helperText: "The current password is saved encrypted and can't be shown. Type a new one (8+ characters) to change it — the student logs in with it.",
        customValidator: (v) => (v && String(v).length < 8 ? "At least 8 characters" : undefined),
      },
      {
        name: "phone",
        label: "Phone",
        type: "custom",
        required: true,
        section: "Account Information",
        helperText: "Pick the country, then type the number",
        // country code + number, saved as "+201012345678"
        render: ({ value, onChange, error }) => <PhoneField value={value} onChange={onChange} error={error} />,
        // a number saved before (even in an old format) can stay as it is, so other fields can still be edited
        customValidator: (v) => (v && v === (student?.phone || "") ? undefined : phoneError(v, { required: true }) || undefined),
      },
      {
        name: "parentphone",
        label: "Parent Phone",
        type: "custom",
        section: "Account Information",
        helperText: "Optional",
        // country code + number, saved as "+201012345678"
        render: ({ value, onChange, error }) => <PhoneField value={value} onChange={onChange} error={error} />,
        customValidator: (v) => (v && v === (student?.parentphone || "") ? undefined : phoneError(v, { required: false }) || undefined),
      },
      {
        name: "category",
        label: "Category",
        type: "select",
        options: categoriesOptions,
        section: "Account Information",
        helperText: "Choose the student's category",
        onChange: handleCategoryChange,
      },
      {
        name: "grade",
        label: "Grade",
        type: "select",
        options: gradesOptions,
        isLoading: loadingGrades,
        isDisabled: loadingGrades,
        section: "Account Information",
        helperText: loadingGrades
          ? "Loading grades..."
          : "Choose the student's grade",
      },
      {
        name: "assistantId",
        label: "Assistant",
        type: "select",
        options: assistantOptions,
        section: "Account Information",
        helperText: "The assistant who follows this student (their reports and risk zone)",
      },
    ],
    [categoriesOptions, gradesOptions, loadingGrades, handleCategoryChange, student?.phone, student?.parentphone, assistantOptions],
  );

  const onSave = async (formData) => {
    const payload = {
      firstname: formData.firstname,
      lastname: formData.lastname,
      nickname: formData.nickname || "",
      email: formData.email,
      password: formData.password || undefined,
      phone: formData.phone || "",
      parentphone: formData.parentphone || "",
      category: formData.category || null,
      grade: formData.grade?.id || formData.grade,
      assistantId: formData.assistantId || null,
    };

    await putData(
      payload,
      `/api/admin/student/${id}`,
      "Student updated successfully",
    );
    navigate("/admin/users/students");
  };

  if (loadingStudent || loadingSelect) return <Loader />;
  if (selectError || selectError2) return <Errorpage />;

  return (
    <AddPage
      title="Edit Student"
      fields={fields}
      onSave={onSave}
      onCancel={() => navigate("/admin/users/students")}
      initialData={{
        firstname: student?.firstname || "",
        lastname: student?.lastname || "",
        nickname: student?.nickname || "",
        email: student?.email || "",
        password: "",
        phone: student?.phone || "",
        parentphone: student?.parentphone || "",
        category: student?.category || "",
        grade: student?.grade?.id || student?.grade || "",
        assistantId: student?.assistantId || "",
      }}
    />
  );
};

export default EditStudent;
