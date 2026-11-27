--
-- PostgreSQL database dump
--

\restrict kD8FXf8c0t5RspLmbta41pJj7HRBzGqzICOJU2z89SV6ckLZOYgqW1Yund6fOLk

-- Dumped from database version 16.15
-- Dumped by pg_dump version 16.15

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: outbound_entries; Type: TABLE; Schema: public; Owner: lottracker
--

CREATE TABLE public.outbound_entries (
    id text DEFAULT (gen_random_uuid())::text NOT NULL,
    parcel_id text NOT NULL,
    quantity_sold integer NOT NULL,
    sold_date timestamp with time zone DEFAULT now() NOT NULL,
    buyer_ref text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT outbound_entries_quantity_sold_check CHECK ((quantity_sold > 0))
);


ALTER TABLE public.outbound_entries OWNER TO lottracker;

--
-- Name: parcels; Type: TABLE; Schema: public; Owner: lottracker
--

CREATE TABLE public.parcels (
    id text DEFAULT (gen_random_uuid())::text NOT NULL,
    gr_number text NOT NULL,
    item_description text NOT NULL,
    received_date timestamp with time zone DEFAULT now() NOT NULL,
    quantity_in integer NOT NULL,
    quantity_sold integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT parcels_quantity_in_check CHECK ((quantity_in > 0)),
    CONSTRAINT quantity_sold_within_bounds CHECK (((quantity_sold >= 0) AND (quantity_sold <= quantity_in)))
);


ALTER TABLE public.parcels OWNER TO lottracker;

--
-- Name: stock_summary; Type: VIEW; Schema: public; Owner: lottracker
--

CREATE VIEW public.stock_summary AS
 SELECT gr_number,
    item_description,
    received_date,
    quantity_in,
    quantity_sold,
    (quantity_in - quantity_sold) AS quantity_remaining,
        CASE
            WHEN ((quantity_in - quantity_sold) > 0) THEN true
            ELSE false
        END AS is_active
   FROM public.parcels
  ORDER BY received_date DESC;


ALTER VIEW public.stock_summary OWNER TO lottracker;

--
-- Data for Name: outbound_entries; Type: TABLE DATA; Schema: public; Owner: lottracker
--

COPY public.outbound_entries (id, parcel_id, quantity_sold, sold_date, buyer_ref, created_at) FROM stdin;
\.


--
-- Data for Name: parcels; Type: TABLE DATA; Schema: public; Owner: lottracker
--

COPY public.parcels (id, gr_number, item_description, received_date, quantity_in, quantity_sold, created_at) FROM stdin;
\.


--
-- Name: outbound_entries outbound_entries_pkey; Type: CONSTRAINT; Schema: public; Owner: lottracker
--

ALTER TABLE ONLY public.outbound_entries
    ADD CONSTRAINT outbound_entries_pkey PRIMARY KEY (id);


--
-- Name: parcels parcels_gr_number_key; Type: CONSTRAINT; Schema: public; Owner: lottracker
--

ALTER TABLE ONLY public.parcels
    ADD CONSTRAINT parcels_gr_number_key UNIQUE (gr_number);


--
-- Name: parcels parcels_pkey; Type: CONSTRAINT; Schema: public; Owner: lottracker
--

ALTER TABLE ONLY public.parcels
    ADD CONSTRAINT parcels_pkey PRIMARY KEY (id);


--
-- Name: idx_outbound_parcel; Type: INDEX; Schema: public; Owner: lottracker
--

CREATE INDEX idx_outbound_parcel ON public.outbound_entries USING btree (parcel_id);


--
-- Name: outbound_entries outbound_entries_parcel_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lottracker
--

ALTER TABLE ONLY public.outbound_entries
    ADD CONSTRAINT outbound_entries_parcel_id_fkey FOREIGN KEY (parcel_id) REFERENCES public.parcels(id);


--
-- PostgreSQL database dump complete
--

\unrestrict kD8FXf8c0t5RspLmbta41pJj7HRBzGqzICOJU2z89SV6ckLZOYgqW1Yund6fOLk

