jest.mock("@/server/auth/session", () => ({ requirePageSessionUser: jest.fn() }));
jest.mock("@/server/modules/recipients/service", () => ({
  listRecipients: jest.fn(),
}));

import { requirePageSessionUser } from "@/server/auth/session";
import { listRecipients } from "@/server/modules/recipients/service";

import { getRecipientsPageData } from "./recipients-page-data";

describe("getRecipientsPageData", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(requirePageSessionUser).mockResolvedValue({
      userUuid: "user-1",
      name: null,
      email: null,
      image: null,
    });
  });

  it("loads recipients directly from the recipients service", async () => {
    jest.mocked(listRecipients).mockResolvedValueOnce({
      ok: true,
      data: {
        recipients: [],
        page: 1,
        pageSize: 10,
        total: 0,
        totalPages: 0,
        hasNext: false,
        hasPrev: false,
      },
    });

    const data = await getRecipientsPageData({ q: "Swiggy", page: "2" });

    expect(listRecipients).toHaveBeenCalledWith(
      expect.objectContaining({
        userUuid: "user-1",
        q: "Swiggy",
        page: 2,
      })
    );
    expect(data.initialRecipientsData.status).toBe("ready");
  });

  it("returns an error state when the service fails", async () => {
    jest.mocked(listRecipients).mockResolvedValueOnce({ ok: false, error: "INTERNAL_ERROR" });

    const data = await getRecipientsPageData({});

    expect(data.initialRecipientsData.status).toBe("error");
    expect(data.initialRecipientsData.message).toBe(
      "Recipients are temporarily unavailable. Try again in a moment."
    );
  });

  it("returns an error state when range bounds are inverted", async () => {
    const data = await getRecipientsPageData({
      minTransactionCount: "10",
      maxTransactionCount: "2",
    });

    expect(listRecipients).not.toHaveBeenCalled();
    expect(data.initialRecipientsData.status).toBe("error");
  });
});
