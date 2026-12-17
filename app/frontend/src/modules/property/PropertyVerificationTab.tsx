import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import {
  PropertyApiError,
  VERIFICATION_GROUP_LABELS,
  VERIFICATION_STATUS_LABELS,
  getPropertyVerification,
  updateOverallPropertyVerification,
  updatePropertyVerificationGroup,
  type PropertyVerificationDetail,
  type VerificationGroup,
  type VerificationStatus,
} from "./property.api";

interface PropertyVerificationTabProps {
  propertyId: string;
  onSessionExpired: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}

interface GroupDraft {
  status: VerificationStatus;
  note: string;
}

const STATUS_BADGE_STYLES: Record<VerificationStatus, string> = {
  UNVERIFIED: "bg-slate-100 text-slate-700 border-slate-200",
  IN_PROGRESS: "bg-blue-50 text-blue-700 border-blue-200",
  VERIFIED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  NEEDS_REVERIFICATION: "bg-amber-50 text-amber-800 border-amber-200",
};

function formatVerifiedAt(iso: string | null): string {
  if (!iso) return "Chưa có";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("vi-VN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function isUnauthorizedError(err: unknown): boolean {
  if (err instanceof PropertyApiError && err.status === 401) {
    return true;
  }
  const msg = err instanceof Error ? err.message : "";
  return msg.includes("401") || msg.toLowerCase().includes("phiên");
}

export function PropertyVerificationTab({
  propertyId,
  onSessionExpired,
  onDirtyChange,
}: PropertyVerificationTabProps) {
  const queryClient = useQueryClient();

  const [drafts, setDrafts] = useState<
    Partial<Record<VerificationGroup, GroupDraft>>
  >({});
  const [groupErrors, setGroupErrors] = useState<
    Partial<Record<VerificationGroup, string>>
  >({});
  const [groupSuccess, setGroupSuccess] = useState<
    Partial<Record<VerificationGroup, string>>
  >({});
  const [overallError, setOverallError] = useState<string | null>(null);
  const [overallSuccess, setOverallSuccess] = useState<string | null>(null);
  const submittingGroupRef = useRef<VerificationGroup | null>(null);

  const verificationQuery = useQuery<PropertyVerificationDetail>({
    queryKey: ["property-verification", propertyId],
    queryFn: () => getPropertyVerification(propertyId),
  });

  useEffect(() => {
    if (
      verificationQuery.error &&
      isUnauthorizedError(verificationQuery.error)
    ) {
      onSessionExpired();
    }
  }, [verificationQuery.error, onSessionExpired]);

  // Synchronize non-dirty drafts when server data updates
  useEffect(() => {
    if (!verificationQuery.data) return;
    setDrafts((prev) => {
      const next: Partial<Record<VerificationGroup, GroupDraft>> = {};
      for (const item of verificationQuery.data.groups) {
        const existingDraft = prev[item.verificationGroup];
        // Keep unsaved local edits if a group has an error or was modified locally
        if (existingDraft && groupErrors[item.verificationGroup]) {
          next[item.verificationGroup] = existingDraft;
        } else {
          next[item.verificationGroup] = {
            status: item.status,
            note: item.note,
          };
        }
      }
      return next;
    });
  }, [verificationQuery.data, groupErrors]);

  const dirtyGroups = useMemo(() => {
    const set = new Set<VerificationGroup>();
    if (!verificationQuery.data) return set;
    for (const item of verificationQuery.data.groups) {
      const draft = drafts[item.verificationGroup];
      if (draft && (draft.status !== item.status || draft.note !== item.note)) {
        set.add(item.verificationGroup);
      }
    }
    return set;
  }, [verificationQuery.data, drafts]);

  useEffect(() => {
    onDirtyChange?.(dirtyGroups.size > 0);
  }, [dirtyGroups.size, onDirtyChange]);

  const groupMutation = useMutation({
    mutationFn: ({
      group,
      status,
      note,
      reverify,
    }: {
      group: VerificationGroup;
      status?: VerificationStatus;
      note?: string;
      reverify?: boolean;
    }) =>
      updatePropertyVerificationGroup(propertyId, group, {
        ...(status !== undefined ? { status } : {}),
        ...(note !== undefined ? { note } : {}),
        ...(reverify ? { reverify: true } : {}),
      }),
    onSuccess: async (updatedDetail, variables) => {
      setGroupErrors((prev) => {
        const next = { ...prev };
        delete next[variables.group];
        return next;
      });
      setGroupSuccess((prev) => ({
        ...prev,
        [variables.group]: variables.reverify
          ? `Đã xác minh lại nhóm "${VERIFICATION_GROUP_LABELS[variables.group]}".`
          : `Đã lưu xác minh nhóm "${VERIFICATION_GROUP_LABELS[variables.group]}".`,
      }));
      setDrafts((prev) => {
        if (!updatedDetail?.groups) return prev;
        const updatedGroup = updatedDetail.groups.find(
          (g) => g.verificationGroup === variables.group,
        );
        if (!updatedGroup) return prev;
        return {
          ...prev,
          [variables.group]: {
            status: updatedGroup.status,
            note: updatedGroup.note,
          },
        };
      });
      submittingGroupRef.current = null;
      queryClient.setQueryData(
        ["property-verification", propertyId],
        updatedDetail,
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["property-verification", propertyId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["property-history", propertyId],
        }),
      ]);
    },
    onError: (err, variables) => {
      submittingGroupRef.current = null;
      if (isUnauthorizedError(err)) {
        onSessionExpired();
        return;
      }
      setGroupSuccess((prev) => {
        const next = { ...prev };
        delete next[variables.group];
        return next;
      });
      setGroupErrors((prev) => ({
        ...prev,
        [variables.group]:
          err instanceof Error
            ? err.message
            : "Cập nhật xác minh nhóm thất bại.",
      }));
    },
  });

  const overallMutation = useMutation({
    mutationFn: (verificationStatus: VerificationStatus) =>
      updateOverallPropertyVerification(propertyId, { verificationStatus }),
    onSuccess: async (updatedDetail) => {
      setOverallError(null);
      setOverallSuccess("Đã cập nhật trạng thái xác minh tổng thể.");
      queryClient.setQueryData(
        ["property-verification", propertyId],
        updatedDetail,
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["property-verification", propertyId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["property", propertyId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["property-history", propertyId],
        }),
      ]);
    },
    onError: (err) => {
      if (isUnauthorizedError(err)) {
        onSessionExpired();
        return;
      }
      setOverallSuccess(null);
      setOverallError(
        err instanceof Error
          ? err.message
          : "Cập nhật trạng thái tổng thể thất bại.",
      );
    },
  });

  if (verificationQuery.isLoading) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Đang tải thông tin xác minh bất động sản...
      </div>
    );
  }

  if (verificationQuery.isError) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        <span>
          {verificationQuery.error instanceof Error
            ? verificationQuery.error.message
            : "Không thể tải thông tin xác minh."}
        </span>
        <button
          type="button"
          onClick={() => void verificationQuery.refetch()}
          className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Thử lại
        </button>
      </div>
    );
  }

  const detail = verificationQuery.data;
  if (!detail || detail.groups.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
        Chưa có dữ liệu các nhóm xác minh cho bất động sản này.
      </div>
    );
  }

  const { summary } = detail;

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              Tổng quan xác minh hồ sơ
            </h2>
            <p className="mt-1 text-sm text-slate-700">
              Đã xác minh{" "}
              <span className="font-semibold text-slate-900">
                {summary.verifiedCount}/{summary.totalGroups}
              </span>{" "}
              nhóm thông tin
              {summary.pendingGroups.length > 0 && (
                <span className="text-slate-500">
                  {" "}
                  • Cần xử lý:{" "}
                  {summary.pendingGroups
                    .map((g) => VERIFICATION_GROUP_LABELS[g])
                    .join(", ")}
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-col gap-1 min-w-[210px]">
            <label
              htmlFor="overall-verification-status"
              className="text-xs font-medium text-slate-600"
            >
              Trạng thái xác minh tổng thể
            </label>
            <select
              id="overall-verification-status"
              value={detail.verificationStatus}
              disabled={overallMutation.isPending}
              onChange={(e) =>
                overallMutation.mutate(e.target.value as VerificationStatus)
              }
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 disabled:opacity-50"
            >
              {(
                Object.keys(VERIFICATION_STATUS_LABELS) as VerificationStatus[]
              ).map((k) => (
                <option key={k} value={k}>
                  {VERIFICATION_STATUS_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-700">
            <ShieldCheck className="h-3.5 w-3.5" />
            Đã xác minh: {summary.verifiedCount}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 font-medium text-blue-700">
            <Clock className="h-3.5 w-3.5" />
            Đang xác minh: {summary.inProgressCount}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-medium text-amber-800">
            <ShieldAlert className="h-3.5 w-3.5" />
            Cần xác minh lại: {summary.needsReverificationCount}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">
            Chưa xác minh: {summary.unverifiedCount}
          </span>
        </div>

        {overallError && (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            {overallError}
          </div>
        )}
        {overallSuccess && (
          <div
            role="status"
            className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700"
          >
            {overallSuccess}
          </div>
        )}

        <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
          Lưu ý: Kết quả xác minh là ghi nhận kiểm tra thủ công nội bộ của người
          quản lý, không thay thế thẩm định pháp lý độc lập.
        </p>
      </div>

      <div className="space-y-3">
        {detail.groups.map((item) => {
          const group = item.verificationGroup;
          const draft = drafts[group] ?? {
            status: item.status,
            note: item.note,
          };
          const isSavingThisGroup =
            groupMutation.isPending && groupMutation.variables?.group === group;
          const isDirty = dirtyGroups.has(group);
          const groupError = groupErrors[group];
          const groupSuccessMsg = groupSuccess[group];

          return (
            <div
              key={group}
              data-testid={`verification-group-${group}`}
              className="rounded-lg border border-slate-200 bg-white p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {VERIFICATION_GROUP_LABELS[group]}
                  </h3>
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE_STYLES[item.status]}`}
                  >
                    {VERIFICATION_STATUS_LABELS[item.status]}
                  </span>
                  {isDirty && (
                    <span className="text-xs font-medium text-amber-600">
                      (Chưa lưu)
                    </span>
                  )}
                </div>

                <span className="text-xs text-slate-500">
                  Xác minh gần nhất:{" "}
                  <span className="font-medium text-slate-700">
                    {formatVerifiedAt(item.verifiedAt)}
                  </span>
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor={`status-${group}`}
                    className="mb-1 block text-xs font-medium text-slate-600"
                  >
                    Trạng thái nhóm
                  </label>
                  <select
                    id={`status-${group}`}
                    aria-label={`Trạng thái ${VERIFICATION_GROUP_LABELS[group]}`}
                    value={draft.status}
                    disabled={isSavingThisGroup}
                    onChange={(e) => {
                      const nextStatus = e.target.value as VerificationStatus;
                      setDrafts((prev) => ({
                        ...prev,
                        [group]: { ...draft, status: nextStatus },
                      }));
                      setGroupSuccess((prev) => {
                        const next = { ...prev };
                        delete next[group];
                        return next;
                      });
                    }}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:opacity-50"
                  >
                    {(
                      Object.keys(
                        VERIFICATION_STATUS_LABELS,
                      ) as VerificationStatus[]
                    ).map((k) => (
                      <option key={k} value={k}>
                        {VERIFICATION_STATUS_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor={`note-${group}`}
                    className="mb-1 block text-xs font-medium text-slate-600"
                  >
                    Ghi chú kiểm chứng
                  </label>
                  <textarea
                    id={`note-${group}`}
                    aria-label={`Ghi chú ${VERIFICATION_GROUP_LABELS[group]}`}
                    rows={2}
                    value={draft.note}
                    disabled={isSavingThisGroup}
                    placeholder="Nhập ghi chú đối chiếu thông tin..."
                    onChange={(e) => {
                      const nextNote = e.target.value;
                      setDrafts((prev) => ({
                        ...prev,
                        [group]: { ...draft, note: nextNote },
                      }));
                      setGroupSuccess((prev) => {
                        const next = { ...prev };
                        delete next[group];
                        return next;
                      });
                    }}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none disabled:opacity-50"
                  />
                </div>
              </div>

              {groupError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{groupError}</span>
                </div>
              )}

              {groupSuccessMsg && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{groupSuccessMsg}</span>
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2">
                {item.status === "VERIFIED" && draft.status === "VERIFIED" && (
                  <button
                    type="button"
                    disabled={isSavingThisGroup}
                    onClick={() => {
                      if (
                        submittingGroupRef.current !== null ||
                        groupMutation.isPending
                      ) {
                        return;
                      }
                      submittingGroupRef.current = group;
                      groupMutation.mutate({
                        group,
                        reverify: true,
                        ...(draft.note !== item.note
                          ? { note: draft.note }
                          : {}),
                      });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-emerald-600 bg-white px-3.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isSavingThisGroup && groupMutation.variables?.reverify
                      ? "Đang xác minh lại..."
                      : "Xác minh lại"}
                  </button>
                )}
                <button
                  type="button"
                  disabled={isSavingThisGroup || !isDirty}
                  onClick={() => {
                    if (
                      submittingGroupRef.current !== null ||
                      groupMutation.isPending
                    ) {
                      return;
                    }
                    submittingGroupRef.current = group;
                    groupMutation.mutate({
                      group,
                      ...(draft.status !== item.status
                        ? { status: draft.status }
                        : {}),
                      ...(draft.note !== item.note ? { note: draft.note } : {}),
                    });
                  }}
                  className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSavingThisGroup && !groupMutation.variables?.reverify
                    ? "Đang lưu..."
                    : "Lưu nhóm"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
