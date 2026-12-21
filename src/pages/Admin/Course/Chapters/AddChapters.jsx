import React, { useMemo, useState, useEffect } from "react";
import { useNavigate, useLocation, useParams } from "react-router-dom";
import { toast } from "react-hot-toast";
import usePost from "@/hooks/usePost";
import useGet from "@/hooks/useGet";
import { CatalogForm, FormSkeleton } from "../parts/catalog";
import Errorpage from "@/components/Errorpage";
import PricePlansField from "@/components/PricePlansField";

const AddChapters = () => {
  const navigate = useNavigate();
  const location = useLocation();

  // ✅ استقبل semesterId من الـ URL params
  const { semesterId: paramSemesterId } = useParams();

  // استقبل courseId من location.state (للـ backward compatibility)
  const { courseId: stateCourseId, semesterId: stateSemesterId } = location.state || {};

  // ✅ استخدم paramSemesterId إذا كان موجود، وإلا استخدم من state
  const semesterId = paramSemesterId || stateSemesterId;

  const { postData, loading: saving } = usePost("/api/admin/chapters");

  const {
    data: teachersRes,
    loading: loadingTeachers,
    error: errorTeachers,
  } = useGet("/api/admin/teacher/selectionTeachers");

  const {
    data: coursesRes,
    loading: loadingCours,
    error,
  } = useGet("/api/admin/teacher/selectionCourses");

  // جلب بيانات الـ semester لمعرفة الـ courseId إن لم يكن متوفراً في الـ state
  const {
    data: semesterRes,
    loading: loadingSemester,
  } = useGet(
    semesterId && !stateCourseId ? `/api/admin/semester/${semesterId}` : null,
  );

  const fetchedSemester =
    semesterRes?.data?.data?.[0] ||
    (Array.isArray(semesterRes?.data?.data)
      ? semesterRes?.data?.data[0]
      : semesterRes?.data?.data) ||
    semesterRes?.data?.semester ||
    semesterRes?.data;

  const [selectedCourseId, setSelectedCourseId] = useState(stateCourseId || "");

  useEffect(() => {
    if (stateCourseId) {
      setSelectedCourseId(stateCourseId);
    } else if (fetchedSemester?.courseId || fetchedSemester?.course?.id) {
      setSelectedCourseId(fetchedSemester?.courseId || fetchedSemester?.course?.id);
    }
  }, [stateCourseId, fetchedSemester]);

  const effectiveCourseId =
    stateCourseId ||
    fetchedSemester?.courseId ||
    fetchedSemester?.course?.id ||
    selectedCourseId;

  const teacherOptions = useMemo(() => {
    return (
      teachersRes?.data?.teacher?.map((t) => ({
        value: t.id,
        label: t.name,
      })) || []
    );
  }, [teachersRes]);

  const courseOptions = useMemo(() => {
    return (
      coursesRes?.data?.courses?.map((c) => ({
        value: c.id,
        label: c.name,
      })) || []
    );
  }, [coursesRes]);

  // ✅ FIELDS UPDATED
  const fields = useMemo(
    () => [
      {
        name: "name",
        label: "Chapter Name",
        type: "text",
        required: true,
        section: "General Information",
      },

      ...(!effectiveCourseId
        ? [
            {
              name: "courseId",
              label: "Course",
              type: "select",
              required: true,
              options: courseOptions,
              section: "General Information",
              onChange: (selectedCourse, setFormData) => {
                setSelectedCourseId(selectedCourse);
                setFormData((prev) => ({
                  ...prev,
                  courseId: selectedCourse,
                }));
              },
            },
          ]
        : []),

      {
        name: "teacherId",
        label: "Teacher",
        type: "select",
        clearable: true,
        placeholder: "No teacher",
        helperText: "Optional",
        options: teacherOptions,
        section: "General Information",
      },

      {
        name: "description",
        label: "Description",
        type: "text",
        section: "General Information",
        helperText: "leave empty for no description",
      },

      {
        name: "preRequisition",
        label: "Pre-requisition",
        type: "text",
        section: "General Information",
        helperText: "leave empty for no pre-requisition",
      },

      {
        name: "whatYouGain",
        label: "What You Will Gain",
        type: "text",
        section: "General Information",
        helperText: "leave empty for no what you will gain",
      },
      {
        name: "pricePlans",
        label: "Price Plans",
        helperText: "Optional — leave empty and set the prices later in Store → Courses",
        type: "custom",
        fullWidth: true,
        section: "General Information",
        render: ({ value, onChange }) => (
          <PricePlansField value={value || []} onChange={onChange} />
        ),
      },
      {
        name: "image",
        label: "Chapter Image",
        type: "file",
        section: "Media",
      },
    ],
    [teacherOptions, courseOptions, effectiveCourseId],
  );

  // default values
  const initialFormValues = useMemo(
    () => ({
      name: "",
      teacherId: "",
      courseId: effectiveCourseId || "",
      pricePlans: [],
      description: "",
      preRequisition: "",
      whatYouGain: "",
      image: "",
    }),
    [effectiveCourseId],
  );

  // file convert
  const fileToBase64 = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  // SAVE
  const onSave = async (formData) => {
    const finalCourseId = effectiveCourseId || formData.courseId;

    // ✅ تحقق من courseId
    if (!finalCourseId) {
      toast.error("Course ID is required. Please select a course and try again.");
      return;
    }

    let imageBase64 = null;

    if (formData.image instanceof File) {
      imageBase64 = await fileToBase64(formData.image);
    }

    // ❗ validation
    // price plans are optional (prices can be set later in Store → Courses); an empty plan row is ignored
    const plans = (formData.pricePlans || []).filter((p) => p && (p.label || p.days || p.priceEgp || p.priceUsd || p.hasDiscount));

    // every plan that was started must be complete
    for (let i = 0; i < plans.length; i++) {
      const plan = plans[i];

      if (!plan.label || !plan.days || !plan.priceEgp || !plan.priceUsd) {
        toast.error(`Plan ${i + 1}: all fields are required`);
        return;
      }

      if (plan.hasDiscount) {
        if (!plan.discountEgp || !plan.discountUsd) {
          toast.error(`Plan ${i + 1}: discount fields are required`);
          return;
        }

        if (
          Number(plan.discountEgp) > Number(plan.priceEgp) ||
          Number(plan.discountUsd) > Number(plan.priceUsd)
        ) {
          toast.error(`Plan ${i + 1}: discount can't be greater than price`);
          return;
        }
      }
    }

    const payload = {
      name: formData.name,
      teacherId: formData.teacherId,
      courseId: finalCourseId,
      pricePlans: plans.map((p) => ({
        label: p.label,
        days: Number(p.days),
        priceEgp: Number(p.priceEgp),
        priceUsd: Number(p.priceUsd),
        hasDiscount: p.hasDiscount || false,
        discountEgp: p.hasDiscount ? Number(p.discountEgp || 0) : undefined,
        discountUsd: p.hasDiscount ? Number(p.discountUsd || 0) : undefined,
      })),
    };

    // ✅ إضافة semesterId إن كان موجود (من الـ URL أو state)
    if (semesterId) payload.semesterId = semesterId;
    if (formData.description) payload.description = formData.description;
    if (formData.preRequisition)
      payload.preRequisition = formData.preRequisition;
    if (formData.whatYouGain) payload.whatYouGain = formData.whatYouGain;
    if (imageBase64) payload.image = imageBase64;

    await postData(
      payload,
      "/api/admin/chapters",
      "Chapter added successfully",
    );

    // ✅ Navigate based on semesterId
    if (semesterId) {
      navigate(`/admin/courses/chapters/semester/${semesterId}`, {
        state: { courseId: finalCourseId, semesterId },
      });
    } else {
      navigate(`/admin/courses/chapters/${finalCourseId}`, {
        state: { courseId: finalCourseId },
      });
    }
  };

  if (
    loadingTeachers ||
    loadingCours ||
    (semesterId && !stateCourseId && loadingSemester)
  )
    return <FormSkeleton />;
  if (error || errorTeachers) return <Errorpage />;

  return (
    <CatalogForm
      crumbs={[
        { label: "Categories", to: "/admin/courses/categories" },
        effectiveCourseId && {
          label: location.state?.courseName || "Course",
          to: semesterId ? `/admin/courses/semester/${effectiveCourseId}` : `/admin/courses/chapters/${effectiveCourseId}`,
          state: { courseId: effectiveCourseId, courseName: location.state?.courseName },
        },
        semesterId && {
          label: location.state?.semesterName || fetchedSemester?.name || "Semester",
          to: `/admin/courses/chapters/semester/${semesterId}`,
          state: { courseId: effectiveCourseId, semesterId, semesterName: location.state?.semesterName, courseName: location.state?.courseName },
        },
        { label: "Add chapter" },
      ]}
      title="Add Chapter"
      fields={fields}
      onSave={onSave}
      onCancel={() => navigate(-1)}
      initialData={initialFormValues}
    />
  );
};

export default AddChapters;
